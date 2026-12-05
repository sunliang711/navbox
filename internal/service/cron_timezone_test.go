package service

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/robfig/cron/v3"
	"github.com/rs/zerolog"
	"github.com/stretchr/testify/require"

	"navbox/internal/model"
)

func TestCronTimezonePersistenceAndReload(t *testing.T) {
	ctx := context.Background()
	store := newMemCronRepo()
	svc := &cronService{cronRepo: store, logger: zerolog.Nop(), entryIDs: make(map[uuid.UUID]cron.EntryID)}
	require.NoError(t, svc.seedDefaults(ctx))
	initial, err := svc.GetTimezone(ctx)
	require.NoError(t, err)
	require.Equal(t, "Local", initial.Timezone)
	svc.c = cron.New(cron.WithParser(cronParser))

	for _, zone := range []string{"Asia/Shanghai", "America/New_York", "Asia/Kathmandu", "UTC", "Local"} {
		t.Run(zone, func(t *testing.T) {
			saved, err := svc.UpdateTimezone(ctx, zone)
			require.NoError(t, err)
			require.Equal(t, zone, saved.Timezone)
			// 新服务实例读取同一存储，验证重启后能够保留设置。
			restarted := &cronService{cronRepo: store}
			loaded, err := restarted.GetTimezone(ctx)
			require.NoError(t, err)
			require.Equal(t, saved, loaded)
			jobs, err := svc.ListJobs(ctx)
			require.NoError(t, err)
			location, err := time.LoadLocation(zone)
			require.NoError(t, err)
			for _, job := range jobs {
				require.Len(t, job.NextRuns, 5)
				preview, err := svc.PreviewSchedule(ctx, job.CronExpr, 5)
				require.NoError(t, err)
				require.Equal(t, job.NextRuns, preview)
				if !job.Enabled {
					continue
				}
				entry := svc.c.Entry(svc.entryIDs[uuid.MustParse(job.ID)])
				require.NotNil(t, entry.Schedule)
				next := entry.Schedule.Next(time.Now()).In(location)
				require.Equal(t, job.NextRuns[0], next)
			}
			require.Len(t, svc.c.Entries(), 2)
		})
	}
	for _, invalid := range []string{"", "../UTC", "Mars/Base", "UTC\n0 0 * * *", "UTC extra"} {
		_, err := svc.UpdateTimezone(ctx, invalid)
		require.Error(t, err)
		zone, err := svc.GetTimezone(ctx)
		require.NoError(t, err)
		require.Equal(t, "Local", zone.Timezone)
	}
}

func TestCronTimezoneScheduleBoundaries(t *testing.T) {
	for _, tc := range []struct {
		name string
		zone string
		expr string
		from string
		want string
	}{
		{"上海零点", "Asia/Shanghai", "0 0 * * *", "2026-12-05T00:00:00Z", "2026-12-05T16:00:00Z"},
		{"分钟偏移", "Asia/Kathmandu", "0 0 * * *", "2026-12-05T00:00:00Z", "2026-12-05T18:15:00Z"},
		{"夏令时开始", "America/New_York", "0 9 * * *", "2026-03-08T00:00:00Z", "2026-03-08T13:00:00Z"},
		{"夏令时结束", "America/New_York", "0 9 * * *", "2026-11-01T00:00:00Z", "2026-11-01T14:00:00Z"},
		{"统一覆盖旧时区前缀", "Asia/Shanghai", "CRON_TZ=UTC 0 0 * * *", "2026-12-05T00:00:00Z", "2026-12-05T16:00:00Z"},
		{"描述符", "Asia/Shanghai", "@daily", "2026-12-05T00:00:00Z", "2026-12-05T16:00:00Z"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			schedule, err := parseCronSchedule(tc.expr, tc.zone)
			require.NoError(t, err)
			from, err := time.Parse(time.RFC3339, tc.from)
			require.NoError(t, err)
			require.Equal(t, tc.want, schedule.Next(from).UTC().Format(time.RFC3339))
		})
	}
	for _, expr := range []string{"CRON_TZ=UTC", "TZ=UTC", "bad", ""} {
		_, err := parseCronSchedule(expr, "Asia/Shanghai")
		require.Error(t, err)
	}
}

func TestCronTimezoneHistoryOffsets(t *testing.T) {
	for _, tc := range []struct {
		input string
		want  string
	}{
		{"2026-01-01T14:00:00Z", "2026-01-01T09:00:00-05:00"},
		{"2026-07-01T13:00:00Z", "2026-07-01T09:00:00-04:00"},
	} {
		at, err := time.Parse(time.RFC3339, tc.input)
		require.NoError(t, err)
		job := mapCronJobResp(model.CronJob{CronExpr: "0 9 * * *", LastRunAt: &at}, "America/New_York")
		require.Equal(t, tc.want, job.LastRunAt.Format(time.RFC3339))
		run := mapCronJobRunResp(model.CronJobRun{StartedAt: at, FinishedAt: &at}, "America/New_York")
		require.Equal(t, tc.want, run.StartedAt.Format(time.RFC3339))
		require.Equal(t, tc.want, run.FinishedAt.Format(time.RFC3339))
		require.True(t, at.Equal(run.StartedAt))
	}
	require.Nil(t, cronTimeInTimezone(nil, "UTC"))
}
