package service

import (
	"context"
	"strings"
	"time"

	"navbox/internal/dto"
)

func cronTimeInTimezone(value *time.Time, timezone string) *time.Time {
	if value == nil {
		return nil
	}
	location, err := time.LoadLocation(timezone)
	if err != nil {
		return value
	}
	// 保留该时间点的时区偏移，供浏览器缺少时区数据时准确显示。
	converted := value.In(location)
	return &converted
}

func (s *cronService) GetTimezone(ctx context.Context) (dto.CronTimezoneResp, error) {
	zone, err := s.cronRepo.GetTimezone(ctx)
	if err != nil {
		return dto.CronTimezoneResp{}, err
	}
	// 未配置时继续使用服务器时区，避免升级后改变既有任务的触发时间。
	if zone == "" {
		zone = "Local"
	}
	return cronTimezoneResponse(zone)
}

func cronTimezoneResponse(zone string) (dto.CronTimezoneResp, error) {
	if zone == "" || len(zone) > 100 || strings.ContainsAny(zone, " \t\r\n") {
		return dto.CronTimezoneResp{}, newValidationError("请选择有效的定时任务时区")
	}
	location, err := time.LoadLocation(zone)
	if err != nil {
		return dto.CronTimezoneResp{}, newValidationError("请选择有效的定时任务时区")
	}
	_, offset := time.Now().In(location).Zone()
	_, serverOffset := time.Now().In(time.Local).Zone()
	return dto.CronTimezoneResp{Timezone: zone, UTCOffsetSeconds: offset, ServerUTCOffsetSeconds: serverOffset}, nil
}

func (s *cronService) UpdateTimezone(ctx context.Context, timezone string) (dto.CronTimezoneResp, error) {
	resp, err := cronTimezoneResponse(strings.TrimSpace(timezone))
	if err != nil {
		return dto.CronTimezoneResp{}, err
	}
	s.timezoneMu.Lock()
	defer s.timezoneMu.Unlock()
	if err := s.cronRepo.SetTimezone(ctx, resp.Timezone); err != nil {
		return dto.CronTimezoneResp{}, err
	}
	if err := s.ReloadAll(ctx); err != nil {
		return dto.CronTimezoneResp{}, err
	}
	return resp, nil
}

func (s *cronService) PreviewSchedule(ctx context.Context, expr string, count int) ([]time.Time, error) {
	if strings.TrimSpace(expr) == "" {
		return nil, newValidationError("cron 表达式不能为空")
	}
	timezone, err := s.GetTimezone(ctx)
	if err != nil {
		return nil, err
	}
	schedule, err := parseCronSchedule(expr, timezone.Timezone)
	if err != nil {
		return nil, newValidationError("cron 表达式无效")
	}
	location, err := time.LoadLocation(timezone.Timezone)
	if err != nil {
		return nil, err
	}
	return previewCronSchedule(schedule, count, location), nil
}
