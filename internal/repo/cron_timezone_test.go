package repo

import (
	"context"
	"errors"
	"regexp"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/stretchr/testify/require"
)

func TestCronRepoTimezone(t *testing.T) {
	db, mock := newMockDB(t)
	store := NewCronRepo(db)
	query := regexp.QuoteMeta(`SELECT * FROM "system_settings" WHERE key = $1 LIMIT $2`)
	for _, zone := range []string{"", "Asia/Shanghai"} {
		rows := sqlmock.NewRows([]string{"key", "value_text"})
		if zone != "" {
			rows.AddRow("cron.timezone", zone)
		}
		mock.ExpectQuery(query).WithArgs("cron.timezone", 1).WillReturnRows(rows)
		got, err := store.GetTimezone(context.Background())
		require.NoError(t, err)
		require.Equal(t, zone, got)
	}
	mock.ExpectBegin()
	mock.ExpectExec(regexp.QuoteMeta(`INSERT INTO "system_settings" ("key","value_text","updated_at") VALUES ($1,$2,$3) ON CONFLICT ("key") DO UPDATE SET "value_text"="excluded"."value_text","updated_at"="excluded"."updated_at"`)).
		WithArgs("cron.timezone", "Asia/Shanghai", sqlmock.AnyArg()).WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectCommit()
	require.NoError(t, store.SetTimezone(context.Background(), "Asia/Shanghai"))
	mock.ExpectQuery(query).WithArgs("cron.timezone", 1).WillReturnError(errors.New("database unavailable"))
	_, err := store.GetTimezone(context.Background())
	require.Error(t, err)
	require.NoError(t, mock.ExpectationsWereMet())
}
