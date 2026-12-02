package service

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/stretchr/testify/require"

	"navbox/internal/dto"
	"navbox/internal/model"
	"navbox/internal/repo"
	"navbox/internal/storage"
)

func TestLocalIconFileName(t *testing.T) {
	tests := []struct {
		name  string
		value string
		want  string
		ok    bool
	}{
		{name: "uploads path", value: "/uploads/icon.png", want: "icon.png", ok: true},
		{name: "relative uploads path", value: "uploads/icon.png", want: "icon.png", ok: true},
		{name: "plain file", value: "icon.webp", want: "icon.webp", ok: true},
		{name: "online url", value: "https://example.com/icon.png", ok: false},
		{name: "nested path", value: "/uploads/a/icon.png", ok: false},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, ok := localIconFileName(tt.value)

			require.Equal(t, tt.ok, ok)
			require.Equal(t, tt.want, got)
		})
	}
}

func TestParseArchiveSitesRejectsDuplicateID(t *testing.T) {
	id := "00000000-0000-0000-0000-000000000001"

	_, _, _, err := parseArchiveSites([]dto.ArchiveSite{
		{ID: id, Title: "A", DefaultURL: "https://a.example.com"},
		{ID: id, Title: "B", DefaultURL: "https://b.example.com"},
	})

	require.ErrorIs(t, err, ErrInvalidInput)
}

func TestReadArchiveRejectsTraversal(t *testing.T) {
	svc := newTestImportExportService(t)
	var buf bytes.Buffer
	writer := zip.NewWriter(&buf)
	fileWriter, err := writer.Create("../navbox.json")
	require.NoError(t, err)
	_, err = fileWriter.Write([]byte(`{}`))
	require.NoError(t, err)
	require.NoError(t, writer.Close())

	_, _, err = svc.readArchive(buf.Bytes())

	require.ErrorIs(t, err, ErrInvalidInput)
}

func TestValidateArchiveIcon(t *testing.T) {
	svc := newTestImportExportService(t)
	content := []byte{
		0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
		0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
		0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
		0x08, 0x04, 0x00, 0x00, 0x00, 0xb5, 0x1c, 0x0c,
		0x02, 0x00, 0x00, 0x00, 0x0b, 0x49, 0x44, 0x41,
		0x54, 0x78, 0xda, 0x63, 0xfc, 0xff, 0x1f, 0x00,
		0x03, 0x03, 0x02, 0x00, 0xef, 0xbf, 0xa7, 0xdb,
		0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44,
		0xae, 0x42, 0x60, 0x82,
	}
	sum := sha256.Sum256(content)
	shaValue := hex.EncodeToString(sum[:])

	err := svc.validateArchiveIcon(dto.ArchiveIcon{
		FileName:  shaValue + ".png",
		SHA256:    shaValue,
		MIMEType:  "image/png",
		SizeBytes: int64(len(content)),
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}, content)

	require.NoError(t, err)
}

func newTestImportExportService(t *testing.T) *importExportService {
	t.Helper()

	store, err := storage.NewIconStore(t.TempDir(), 1024*1024)
	require.NoError(t, err)

	return &importExportService{store: store}
}

func TestArchiveSiteEnabledCompatibility(t *testing.T) {
	for _, field := range []string{"", `,"is_enabled":true`, `,"is_enabled":false`} {
		var archive dto.NavboxArchive
		err := json.Unmarshal([]byte(`{"sites":[{"id":"00000000-0000-0000-0000-000000000001","title":"Test","default_url":"https://example.com"`+field+`}]}`), &archive)
		require.NoError(t, err)
		sites, _, _, err := parseArchiveSites(archive.Sites)
		require.NoError(t, err)
		want := field != `,"is_enabled":false`
		require.Equal(t, want, sites[0].Enabled())
		exported := mapArchiveSites(sites, nil)
		require.NotNil(t, exported[0].IsEnabled)
		require.Equal(t, want, *exported[0].IsEnabled)
		content, err := json.Marshal(exported)
		require.NoError(t, err)
		var roundTrip []dto.ArchiveSite
		require.NoError(t, json.Unmarshal(content, &roundTrip))
		sites, _, _, err = parseArchiveSites(roundTrip)
		require.NoError(t, err)
		require.Equal(t, want, sites[0].Enabled())
	}
}

type memImportExportRepo struct {
	exportData  repo.ExportData
	icons       []model.Icon
	safeKeepJob *model.CronJob
	imported    []repo.ImportBatch
}

func (m *memImportExportRepo) LoadExportData(_ context.Context, _ repo.ExportFilter) (repo.ExportData, error) {
	return m.exportData, nil
}

func (m *memImportExportRepo) ListAllIcons(_ context.Context) ([]model.Icon, error) {
	return m.icons, nil
}

func (m *memImportExportRepo) ListIconsByFileNames(_ context.Context, _ []string) ([]model.Icon, error) {
	return nil, nil
}

func (m *memImportExportRepo) LoadSafeKeepJob(_ context.Context) (*model.CronJob, error) {
	if m.safeKeepJob == nil {
		return nil, nil
	}
	cp := *m.safeKeepJob
	return &cp, nil
}

func (m *memImportExportRepo) LoadImportExistingData(_ context.Context, _ repo.ImportLookupKeys) (repo.ImportExistingData, error) {
	return repo.ImportExistingData{}, nil
}

func (m *memImportExportRepo) Import(_ context.Context, batch repo.ImportBatch) error {
	m.imported = append(m.imported, batch)
	if batch.SafeKeepJob != nil {
		cp := *batch.SafeKeepJob
		m.safeKeepJob = &cp
	}
	return nil
}

type memMultipartFile struct {
	*bytes.Reader
}

func (m memMultipartFile) Close() error {
	return nil
}

func TestExportAndImportSafeKeepCrossKey(t *testing.T) {
	ctx := context.Background()
	srcCipher := newTestStaticCipher(t)
	dstCipher := newTestStaticCipher(t)

	encKey, err := srcCipher.EncryptString("sk_live_secret_123")
	require.NoError(t, err)
	cfgJSON, err := json.Marshal(SafeKeepBackupConfig{
		APIBaseURL:      "https://safekeep.example.com",
		APIKeyEncrypted: encKey,
		Targets:         "s3-prod,nas",
		Path:            "prod/navbox",
		Mode:            "async",
		Rename:          "navbox-latest.zip",
		SkipDedup:       true,
		SkipTLSVerify:   true,
	})
	require.NoError(t, err)

	srcJob := defaultSafeKeepCronJob(time.Now().UTC())
	srcJob.CronExpr = "0 3 * * 2"
	srcJob.Enabled = true
	srcJob.TimeoutSec = 600
	srcJob.ConfigJSON = string(cfgJSON)

	srcRepo := &memImportExportRepo{
		safeKeepJob: &srcJob,
	}
	srcStore, err := storage.NewIconStore(t.TempDir(), 1024*1024)
	require.NoError(t, err)
	srcSvc := NewImportExportService(srcRepo, srcStore, srcCipher)

	exported, err := srcSvc.Export(ctx, dto.ExportReq{})
	require.NoError(t, err)
	require.True(t, exported.IncludedSafeKeep)

	// Verify archive JSON contains plaintext API key rather than source ciphertext.
	reader, err := zip.NewReader(bytes.NewReader(exported.Content), int64(len(exported.Content)))
	require.NoError(t, err)
	var archive dto.NavboxArchive
	for _, f := range reader.File {
		if f.Name == archiveJSONName {
			raw, rErr := readZipFile(f, maxArchiveJSONBytes)
			require.NoError(t, rErr)
			require.NoError(t, json.Unmarshal(raw, &archive))
		}
	}
	require.NotNil(t, archive.SafeKeep)
	require.Equal(t, "0 3 * * 2", archive.SafeKeep.CronExpr)
	require.True(t, archive.SafeKeep.Enabled)
	require.Equal(t, 600, archive.SafeKeep.TimeoutSec)
	require.Equal(t, "https://safekeep.example.com", archive.SafeKeep.APIBaseURL)
	require.Equal(t, "sk_live_secret_123", archive.SafeKeep.APIKey)
	require.Equal(t, "s3-prod,nas", archive.SafeKeep.Targets)
	require.Equal(t, "prod/navbox", archive.SafeKeep.Path)
	require.Equal(t, "async", archive.SafeKeep.Mode)
	require.Equal(t, "navbox-latest.zip", archive.SafeKeep.Rename)
	require.True(t, archive.SafeKeep.SkipDedup)
	require.True(t, archive.SafeKeep.SkipTLSVerify)

	// Target environment has default unconfigured safekeep_backup row and a different cipher key.
	dstDefaultJob := defaultSafeKeepCronJob(time.Now().UTC())
	dstRepo := &memImportExportRepo{
		safeKeepJob: &dstDefaultJob,
	}
	dstStore, err := storage.NewIconStore(t.TempDir(), 1024*1024)
	require.NoError(t, err)
	dstSvc := NewImportExportService(dstRepo, dstStore, dstCipher)
	reloadCount := 0
	dstSvc.(interface{ SetCronReloader(func(context.Context) error) }).SetCronReloader(func(context.Context) error {
		reloadCount++
		return nil
	})

	report, err := dstSvc.Import(ctx, memMultipartFile{bytes.NewReader(exported.Content)})
	require.NoError(t, err)
	require.Equal(t, 1, report.Imported.SafeKeep)
	require.Equal(t, 0, report.Skipped.SafeKeep)
	require.Empty(t, report.Conflicts)
	require.Equal(t, 1, reloadCount)
	require.NotNil(t, dstRepo.safeKeepJob)
	require.Equal(t, "0 3 * * 2", dstRepo.safeKeepJob.CronExpr)
	require.True(t, dstRepo.safeKeepJob.Enabled)
	require.Equal(t, 600, dstRepo.safeKeepJob.TimeoutSec)

	revealed, err := RevealSafeKeepBackupAPIKey(dstCipher, dstRepo.safeKeepJob.ConfigJSON)
	require.NoError(t, err)
	require.Equal(t, "sk_live_secret_123", revealed)

	// Importing again when SafeKeep is already configured skips it with conflict.
	report2, err := dstSvc.Import(ctx, memMultipartFile{bytes.NewReader(exported.Content)})
	require.NoError(t, err)
	require.Equal(t, 0, report2.Imported.SafeKeep)
	require.Equal(t, 1, report2.Skipped.SafeKeep)
	require.Len(t, report2.Conflicts, 1)
	require.Equal(t, "safekeep", report2.Conflicts[0].Type)
	require.Equal(t, 1, reloadCount)
}

func TestExportSafeKeepScopeAndDefaults(t *testing.T) {
	ctx := context.Background()
	cipher := newTestStaticCipher(t)
	encKey, err := cipher.EncryptString("sk_key")
	require.NoError(t, err)
	cfgJSON, err := json.Marshal(SafeKeepBackupConfig{
		APIBaseURL:      "https://sk.local",
		APIKeyEncrypted: encKey,
		Path:            "navbox-backups",
		Mode:            "sync",
	})
	require.NoError(t, err)
	job := defaultSafeKeepCronJob(time.Now().UTC())
	job.ConfigJSON = string(cfgJSON)

	store, err := storage.NewIconStore(t.TempDir(), 1024*1024)
	require.NoError(t, err)
	svc := NewImportExportService(&memImportExportRepo{safeKeepJob: &job}, store, cipher)

	siteID := uuid.NewString()
	// Partial export with nil IncludeSafeKeep excludes SafeKeep by default.
	partialDefault, err := svc.Export(ctx, dto.ExportReq{SiteIDs: []string{siteID}})
	require.NoError(t, err)
	require.False(t, partialDefault.IncludedSafeKeep)

	// Partial export with explicit IncludeSafeKeep=true includes SafeKeep.
	partialIncluded, err := svc.Export(ctx, dto.ExportReq{SiteIDs: []string{siteID}, IncludeSafeKeep: boolPointer(true)})
	require.NoError(t, err)
	require.True(t, partialIncluded.IncludedSafeKeep)

	// Full export with explicit IncludeSafeKeep=false excludes SafeKeep.
	fullExcluded, err := svc.Export(ctx, dto.ExportReq{IncludeSafeKeep: boolPointer(false)})
	require.NoError(t, err)
	require.False(t, fullExcluded.IncludedSafeKeep)

	// Unconfigured SafeKeep is omitted even on full export.
	unconfiguredJob := defaultSafeKeepCronJob(time.Now().UTC())
	unconfiguredSvc := NewImportExportService(&memImportExportRepo{safeKeepJob: &unconfiguredJob}, store, cipher)
	fullUnconfigured, err := unconfiguredSvc.Export(ctx, dto.ExportReq{})
	require.NoError(t, err)
	require.False(t, fullUnconfigured.IncludedSafeKeep)
}

func TestBuildImportedSafeKeepJobValidation(t *testing.T) {
	cipher := newTestStaticCipher(t)

	_, err := BuildImportedSafeKeepJob(cipher, dto.ArchiveSafeKeepConfig{
		CronExpr: "invalid",
	})
	require.ErrorIs(t, err, ErrInvalidInput)

	_, err = BuildImportedSafeKeepJob(cipher, dto.ArchiveSafeKeepConfig{
		CronExpr:   "0 4 * * 1",
		APIBaseURL: "ftp://invalid",
	})
	require.ErrorIs(t, err, ErrInvalidInput)

	_, err = BuildImportedSafeKeepJob(cipher, dto.ArchiveSafeKeepConfig{
		CronExpr:   "0 4 * * 1",
		APIBaseURL: "https://sk.local",
		APIKey:     "*****",
	})
	require.ErrorIs(t, err, ErrInvalidInput)

	_, err = BuildImportedSafeKeepJob(cipher, dto.ArchiveSafeKeepConfig{
		CronExpr:   "0 4 * * 1",
		Enabled:    true,
		APIBaseURL: "https://sk.local",
	})
	require.ErrorIs(t, err, ErrInvalidInput)
}
