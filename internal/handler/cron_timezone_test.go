package handler

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/rs/zerolog"
	"github.com/stretchr/testify/require"

	"navbox/internal/dto"
	"navbox/internal/middleware"
)

func TestCronTimezoneRoutesPermissionsAndAudit(t *testing.T) {
	gin.SetMode(gin.TestMode)
	audit := &stubAuditService{}
	for _, role := range []string{"admin", "viewer"} {
		router := gin.New()
		admin := router.Group("/api/v1/admin", func(c *gin.Context) {
			middleware.SetCurrentAccount(c, dto.AccountResp{Role: role})
		}, middleware.AdminPermissions())
		NewCronHandler(&stubCronService{}, audit, zerolog.Nop()).RegisterAdminRoutes(admin)
		for _, tc := range []struct {
			method string
			body   string
			status int
		}{
			{http.MethodGet, "", http.StatusOK},
			{http.MethodPut, `{"timezone":"Asia/Shanghai"}`, http.StatusOK},
			{http.MethodPut, `{"timezone":"Mars/Base"}`, http.StatusBadRequest},
			{http.MethodPut, `{}`, http.StatusBadRequest},
		} {
			recorder := httptest.NewRecorder()
			request := httptest.NewRequest(tc.method, "/api/v1/admin/cron-jobs/timezone", strings.NewReader(tc.body))
			request.Header.Set("Content-Type", "application/json")
			router.ServeHTTP(recorder, request)
			want := tc.status
			if role == "viewer" && tc.method != http.MethodGet {
				want = http.StatusForbidden
			}
			require.Equal(t, want, recorder.Code)
			if tc.method == http.MethodGet {
				require.Contains(t, recorder.Body.String(), `"timezone":"UTC"`)
			}
		}
	}
	require.Len(t, audit.recorded, 1)
	require.Equal(t, "cron.update", audit.recorded[0].Action)
	require.Equal(t, "timezone", audit.recorded[0].ResourceID)
	require.Equal(t, "Asia/Shanghai", audit.recorded[0].Detail.(map[string]any)["timezone"])
}
