package handler

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"

	"navbox/internal/dto"
	"navbox/internal/service"
)

type duplicateSiteService struct {
	service.SiteService
	sourceID string
	resp     *dto.SiteResp
	err      error
}

func (s *duplicateSiteService) DuplicateSite(_ context.Context, id string) (*dto.SiteResp, error) {
	s.sourceID = id
	return s.resp, s.err
}

func TestDuplicateSiteHandlerSuccessAndAudit(t *testing.T) {
	gin.SetMode(gin.TestMode)
	svc := &duplicateSiteService{
		resp: &dto.SiteResp{
			ID:         "22222222-2222-2222-2222-222222222222",
			Title:      "GitHub (copy)",
			DefaultURL: "https://github.com",
			IsEnabled:  true,
		},
	}
	auditSvc := &stubAuditService{}
	h := NewSiteHandler(svc, auditSvc)
	router := gin.New()
	h.RegisterAdminRoutes(router.Group("/api/v1/admin"))

	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/v1/admin/sites/11111111-1111-1111-1111-111111111111/duplicate", nil))

	require.Equal(t, http.StatusOK, rec.Code)
	require.Equal(t, "11111111-1111-1111-1111-111111111111", svc.sourceID)

	var body struct {
		Code int          `json:"code"`
		Data dto.SiteResp `json:"data"`
	}
	require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &body))
	require.Equal(t, 200, body.Code)
	require.Equal(t, "GitHub (copy)", body.Data.Title)

	require.Len(t, auditSvc.recorded, 1)
	require.Equal(t, "site.duplicate", auditSvc.recorded[0].Action)
	require.Equal(t, "22222222-2222-2222-2222-222222222222", auditSvc.recorded[0].ResourceID)
}

func TestDuplicateSiteHandlerNotFound(t *testing.T) {
	gin.SetMode(gin.TestMode)
	svc := &duplicateSiteService{err: service.ErrNotFound}
	h := NewSiteHandler(svc, nil)
	router := gin.New()
	h.RegisterAdminRoutes(router.Group("/api/v1/admin"))

	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/v1/admin/sites/11111111-1111-1111-1111-111111111111/duplicate", nil))

	require.Equal(t, http.StatusNotFound, rec.Code)
}
