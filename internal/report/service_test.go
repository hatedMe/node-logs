package report

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/hatedMe/node-logs/internal/store"
)

type stubQuerier struct {
	sources  []store.SourceRow
	overview store.OverviewRow
	trend    []store.TrendRow
	pages    []store.PageRow
	total    int
	devices  []store.DeviceRow
	entry    []store.PageSessionRow
	entryTot int
	exit     []store.PageSessionRow
	exitTot  int
	err      error
}

func (s *stubQuerier) GetSources(_ context.Context, _ string, _, _ time.Time) ([]store.SourceRow, error) {
	return s.sources, s.err
}

func (s *stubQuerier) GetOverview(_ context.Context, _ string, _, _ time.Time) (store.OverviewRow, error) {
	return s.overview, s.err
}
func (s *stubQuerier) GetTrend(_ context.Context, _ string, _, _ time.Time) ([]store.TrendRow, error) {
	return s.trend, s.err
}
func (s *stubQuerier) GetPages(_ context.Context, _ string, _, _ time.Time, _ string, _, _ int) ([]store.PageRow, int, error) {
	return s.pages, s.total, s.err
}
func (s *stubQuerier) GetDevices(_ context.Context, _ string, _, _ time.Time) ([]store.DeviceRow, error) {
	return s.devices, s.err
}
func (s *stubQuerier) GetEntryPages(_ context.Context, _ string, _, _ time.Time, _, _ int) ([]store.PageSessionRow, int, error) {
	return s.entry, s.entryTot, s.err
}
func (s *stubQuerier) GetExitPages(_ context.Context, _ string, _, _ time.Time, _, _ int) ([]store.PageSessionRow, int, error) {
	return s.exit, s.exitTot, s.err
}

func testService(q *stubQuerier) *Service {
	return &Service{DB: q, MaxRangeDays: 90}
}

func TestOverviewOK(t *testing.T) {
	svc := testService(&stubQuerier{overview: store.OverviewRow{PV: 10, UV: 5, IPCount: 4, Sessions: 3, Bounces: 1}})
	ov, err := svc.Overview(context.Background(), "800800", "2026-11-01", "2026-11-12")
	if err != nil {
		t.Fatalf("Overview 失败: %v", err)
	}
	if ov.PV != 10 || ov.UV != 5 || ov.IPCount != 4 || ov.Sessions != 3 {
		t.Errorf("总览指标错误: %+v", ov)
	}
	if ov.BounceRate == nil || *ov.BounceRate < 0.333 || *ov.BounceRate > 0.334 {
		t.Errorf("跳出率应为 1/3: %+v", ov.BounceRate)
	}
}

func TestOverviewNoSessions(t *testing.T) {
	svc := testService(&stubQuerier{})
	ov, err := svc.Overview(context.Background(), "800800", "2026-11-01", "2026-11-12")
	if err != nil {
		t.Fatalf("Overview 失败: %v", err)
	}
	if ov.BounceRate != nil {
		t.Errorf("无会话时跳出率应为 null: %+v", ov.BounceRate)
	}
}

func TestDateValidation(t *testing.T) {
	svc := testService(&stubQuerier{})
	cases := map[string][2]string{
		"非法 from":    {"abc", "2026-11-12"},
		"非法 to":      {"2026-11-01", "2026-13-40"},
		"from 晚于 to": {"2026-11-12", "2026-11-01"},
		"范围超限":       {"2026-01-01", "2026-12-31"},
	}
	for name, dates := range cases {
		t.Run(name, func(t *testing.T) {
			_, err := svc.Overview(context.Background(), "800800", dates[0], dates[1])
			var rerr *Error
			if !errors.As(err, &rerr) || rerr.Code != 400 {
				t.Errorf("%s 应返回 400，实际为 %v", name, err)
			}
		})
	}
}

func TestTrendOK(t *testing.T) {
	svc := testService(&stubQuerier{trend: []store.TrendRow{
		{Date: time.Date(2026, 11, 12, 0, 0, 0, 0, time.UTC), PV: 10, Sessions: 2, Bounces: 1},
		{Date: time.Date(2026, 11, 13, 0, 0, 0, 0, time.UTC), PV: 7},
	}})
	points, err := svc.Trend(context.Background(), "800800", "2026-11-12", "2026-11-13")
	if err != nil {
		t.Fatalf("Trend 失败: %v", err)
	}
	if len(points) != 2 || points[0].Date != "2026-11-12" || points[1].Date != "2026-11-13" {
		t.Fatalf("趋势日期错误: %+v", points)
	}
	if points[0].BounceRate == nil || *points[0].BounceRate != 0.5 {
		t.Errorf("趋势跳出率错误: %+v", points[0])
	}
	if points[1].BounceRate != nil {
		t.Errorf("无会话日跳出率应为 null: %+v", points[1])
	}
}

func TestTrendFillsMissingUTCDates(t *testing.T) {
	for _, tc := range []struct {
		name string
		rows []store.TrendRow
	}{
		{name: "跨年缺天", rows: []store.TrendRow{{Date: time.Date(2026, 12, 31, 0, 0, 0, 0, time.UTC), PV: 5, Sessions: 2, Bounces: 1}}},
		{name: "整段无数据"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got, err := testService(&stubQuerier{trend: tc.rows}).Trend(context.Background(), "800800", "2026-12-29", "2027-01-04")
			wantDates := []string{"2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04"}
			if err != nil || len(got) != len(wantDates) {
				t.Fatalf("应返回 7 天趋势，实际为 %+v，err=%v", got, err)
			}
			for i, date := range wantDates {
				p := got[i]
				if i == 2 && len(tc.rows) > 0 {
					if p.Date != date || p.PV != 5 || p.Sessions != 2 || p.BounceRate == nil || *p.BounceRate != 0.5 {
						t.Errorf("已有记录被改变: %+v", p)
					}
				} else if p != (TrendPoint{Date: date}) {
					t.Errorf("%s 应返回零计数和空跳出率: %+v", date, p)
				}
			}
		})
	}
}

func TestPagesOK(t *testing.T) {
	svc := testService(&stubQuerier{
		pages: []store.PageRow{{URL: "/a", PV: 12, UV: 5, Sessions: 3}},
		total: 2,
	})
	res, err := svc.Pages(context.Background(), "800800", "2026-11-01", "2026-11-12", "pv", 1, 20)
	if err != nil {
		t.Fatalf("Pages 失败: %v", err)
	}
	if res.Total != 2 || len(res.Items) != 1 || res.Items[0].URL != "/a" {
		t.Errorf("页面结果错误: %+v", res)
	}
	if res.Page != 1 || res.PageSize != 20 {
		t.Errorf("分页回显错误: %+v", res)
	}
}

func TestPagesValidation(t *testing.T) {
	svc := testService(&stubQuerier{})
	cases := map[string]struct {
		sort     string
		page     int
		pageSize int
	}{
		"非法排序":  {sort: "xxx", page: 1, pageSize: 20},
		"页码为零":  {sort: "pv", page: 0, pageSize: 20},
		"页大小为零": {sort: "pv", page: 1, pageSize: 0},
		"页大小超限": {sort: "pv", page: 1, pageSize: 101},
		"非法日期":  {sort: "pv", page: 1, pageSize: 20},
	}
	for name, c := range cases {
		t.Run(name, func(t *testing.T) {
			from, to := "2026-11-01", "2026-11-12"
			if name == "非法日期" {
				from = "bad"
			}
			_, err := svc.Pages(context.Background(), "800800", from, to, c.sort, c.page, c.pageSize)
			var rerr *Error
			if !errors.As(err, &rerr) || rerr.Code != 400 {
				t.Errorf("%s 应返回 400，实际为 %v", name, err)
			}
		})
	}
}

func TestDevicesGrouping(t *testing.T) {
	svc := testService(&stubQuerier{devices: []store.DeviceRow{
		{Dimension: "browser", Value: "Chrome", PV: 8, UV: 4},
		{Dimension: "system", Value: "Windows", PV: 8, UV: 4},
		{Dimension: "device", Value: "desktop", PV: 8, UV: 4},
	}})
	res, err := svc.Devices(context.Background(), "800800", "2026-11-01", "2026-11-12")
	if err != nil {
		t.Fatalf("Devices 失败: %v", err)
	}
	if len(res.Browser) != 1 || res.Browser[0].Value != "Chrome" || res.Browser[0].PV != 8 || res.Browser[0].UV != 4 {
		t.Errorf("浏览器分组错误: %+v", res)
	}
	if len(res.System) != 1 || len(res.Device) != 1 {
		t.Errorf("系统/设备分组错误: %+v", res)
	}
}

func TestDevicesEmpty(t *testing.T) {
	svc := testService(&stubQuerier{})
	res, err := svc.Devices(context.Background(), "800800", "2026-11-01", "2026-11-12")
	if err != nil {
		t.Fatalf("Devices 失败: %v", err)
	}
	if res.Browser == nil || res.System == nil || res.Device == nil {
		t.Errorf("空数据时各维度应返回空数组: %+v", res)
	}
}

func TestStoreErrorPassthrough(t *testing.T) {
	svc := testService(&stubQuerier{err: errors.New("pg down")})
	if _, err := svc.Overview(context.Background(), "800800", "2026-11-01", "2026-11-12"); err == nil {
		t.Error("存储错误应透传，实际为 nil")
	}
}

func TestEntryPagesOK(t *testing.T) {
	svc := testService(&stubQuerier{
		entry: []store.PageSessionRow{
			{URL: "/home", Sessions: 4, Bounces: 1, TotalSessions: 10},
			{URL: "/ad", Sessions: 2, Bounces: 2, TotalSessions: 10},
		},
		entryTot: 2,
	})
	res, err := svc.EntryPages(context.Background(), "800800", "2026-11-01", "2026-11-12", 1, 20)
	if err != nil {
		t.Fatalf("EntryPages 失败: %v", err)
	}
	if res.Total != 2 || len(res.Items) != 2 {
		t.Fatalf("入口页结果错误: %+v", res)
	}
	home := res.Items[0]
	if home.URL != "/home" || home.Sessions != 4 || home.Bounces != 1 {
		t.Errorf("入口页 /home 汇总错误: %+v", home)
	}
	if home.BounceRate == nil || *home.BounceRate < 0.249 || *home.BounceRate > 0.251 {
		t.Errorf("入口页跳出率应为 0.25: %+v", home.BounceRate)
	}
	if home.Share == nil || *home.Share != 0.4 {
		t.Errorf("入口页占比应为 0.4: %+v", home.Share)
	}
}

func TestEntryPagesValidation(t *testing.T) {
	svc := testService(&stubQuerier{})
	cases := map[string]struct {
		from, to string
		page     int
		pageSize int
	}{
		"页码为零":  {from: "2026-11-01", to: "2026-11-12", page: 0, pageSize: 20},
		"页大小超限": {from: "2026-11-01", to: "2026-11-12", page: 1, pageSize: 101},
		"非法日期":  {from: "bad", to: "2026-11-12", page: 1, pageSize: 20},
	}
	for name, c := range cases {
		t.Run(name, func(t *testing.T) {
			_, err := svc.EntryPages(context.Background(), "800800", c.from, c.to, c.page, c.pageSize)
			var rerr *Error
			if !errors.As(err, &rerr) || rerr.Code != 400 {
				t.Errorf("%s 应返回 400，实际为 %v", name, err)
			}
		})
	}
}

func TestExitPagesOK(t *testing.T) {
	svc := testService(&stubQuerier{
		exit: []store.PageSessionRow{
			{URL: "/home", Sessions: 4, TotalSessions: 10},
		},
		exitTot: 1,
	})
	res, err := svc.ExitPages(context.Background(), "800800", "2026-11-01", "2026-11-12", 1, 20)
	if err != nil {
		t.Fatalf("ExitPages 失败: %v", err)
	}
	if res.Total != 1 || len(res.Items) != 1 {
		t.Fatalf("退出页结果错误: %+v", res)
	}
	it := res.Items[0]
	if it.URL != "/home" || it.Sessions != 4 {
		t.Errorf("退出页 /home 汇总错误: %+v", it)
	}
	if it.Share == nil || *it.Share != 0.4 {
		t.Errorf("退出页占比应为 0.4: %+v", it.Share)
	}
}
