package store

import (
	"context"
	"testing"
	"time"
)

func TestReportQueries(t *testing.T) {
	s := testStore(t)
	ensureApp(t, s, "800800")
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	day1 := time.Date(2026, 11, 12, 0, 0, 0, 0, time.UTC)
	day2 := time.Date(2026, 11, 13, 0, 0, 0, 0, time.UTC)

	if err := s.UpsertDailyStats(ctx, StatsDelta{AppID: "800800", Date: day1, PV: 10, UV: 5, IPCount: 4, Sessions: 3, Bounces: 1}); err != nil {
		t.Fatalf("种子数据失败: %v", err)
	}
	if err := s.UpsertDailyStats(ctx, StatsDelta{AppID: "800800", Date: day2, PV: 7, UV: 2, IPCount: 2, Sessions: 1}); err != nil {
		t.Fatalf("种子数据失败: %v", err)
	}
	if err := s.UpsertPageStats(ctx, "800800", day1, []PageDelta{{URL: "/a", PV: 5, UV: 3, Sessions: 2}, {URL: "/b", PV: 5, UV: 2, Sessions: 1}}); err != nil {
		t.Fatalf("种子数据失败: %v", err)
	}
	if err := s.UpsertPageStats(ctx, "800800", day2, []PageDelta{{URL: "/a", PV: 7, UV: 2, Sessions: 1}}); err != nil {
		t.Fatalf("种子数据失败: %v", err)
	}
	devices := []DeviceDelta{
		{Dimension: "browser", Value: "Chrome", PV: 8, UV: 4},
		{Dimension: "browser", Value: "Firefox", PV: 2, UV: 1},
		{Dimension: "system", Value: "Windows", PV: 9, UV: 5},
		{Dimension: "device", Value: "desktop", PV: 10, UV: 5},
	}
	if err := s.UpsertDeviceStats(ctx, "800800", day1, devices); err != nil {
		t.Fatalf("种子数据失败: %v", err)
	}

	ov, err := s.GetOverview(ctx, "800800", day1, day2)
	if err != nil {
		t.Fatalf("GetOverview 失败: %v", err)
	}
	if ov.PV != 17 || ov.UV != 7 || ov.IPCount != 6 || ov.Sessions != 4 || ov.Bounces != 1 {
		t.Errorf("总览错误: %+v", ov)
	}
	ov1, err := s.GetOverview(ctx, "800800", day1, day1)
	if err != nil || ov1.PV != 10 {
		t.Errorf("单日总览错误: (%+v, %v)", ov1, err)
	}
	ovEmpty, err := s.GetOverview(ctx, "no-such", day1, day2)
	if err != nil || ovEmpty.PV != 0 {
		t.Errorf("未知应用应返回零值: (%+v, %v)", ovEmpty, err)
	}

	trend, err := s.GetTrend(ctx, "800800", day1, day2)
	if err != nil {
		t.Fatalf("GetTrend 失败: %v", err)
	}
	if len(trend) != 2 || trend[0].PV != 10 || trend[1].PV != 7 {
		t.Fatalf("趋势错误: %+v", trend)
	}
	if trend[0].Date.Day() != 12 || trend[1].Date.Day() != 13 {
		t.Errorf("趋势应按日期升序: %+v", trend)
	}

	pages, total, err := s.GetPages(ctx, "800800", day1, day2, "pv", 10, 0)
	if err != nil {
		t.Fatalf("GetPages 失败: %v", err)
	}
	if total != 2 || len(pages) != 2 {
		t.Fatalf("页面排行错误: total=%d pages=%+v", total, pages)
	}
	if pages[0].URL != "/a" || pages[0].PV != 12 || pages[0].UV != 5 {
		t.Errorf("页面 /a 汇总错误: %+v", pages[0])
	}
	paged, total, err := s.GetPages(ctx, "800800", day1, day2, "pv", 1, 1)
	if err != nil || total != 2 || len(paged) != 1 || paged[0].URL != "/b" {
		t.Errorf("页面分页错误: total=%d pages=%+v err=%v", total, paged, err)
	}
	all, _, err := s.GetPages(ctx, "800800", day1, day1, "pv", 0, 0)
	if err != nil || len(all) != 2 || all[0].URL != "/a" || all[1].URL != "/b" {
		t.Fatalf("全量页面排行应包含两个并列页面并按 URL 排序: %+v, %v", all, err)
	}
	byUV, _, err := s.GetPages(ctx, "800800", day1, day2, "uv", 10, 0)
	if err != nil || byUV[0].URL != "/a" {
		t.Errorf("按 UV 排序错误: %+v err=%v", byUV, err)
	}

	devRows, err := s.GetDevices(ctx, "800800", day1, day1)
	if err != nil {
		t.Fatalf("GetDevices 失败: %v", err)
	}
	if len(devRows) != 4 {
		t.Fatalf("设备行数应为 4，实际 %+v", devRows)
	}
	for _, row := range devRows {
		if row.Dimension == "browser" && row.Value == "Chrome" && (row.PV != 8 || row.UV != 4) {
			t.Errorf("Chrome 设备行应含 PV=8 UV=4，实际 %+v", row)
		}
	}
}

func TestEntryExitPages(t *testing.T) {
	s := testStore(t)
	ensureApp(t, s, "800800")
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	day1 := time.Date(2026, 11, 12, 0, 0, 0, 0, time.UTC)

	// 3 个会话：2 个从 /home 进入，1 个从 /ad 进入。
	sessions := []Session{
		// 双事件会话：入 /home 出 /buy，跳出数为 0。
		{SessionID: "s1", AppID: "800800", VisitorID: "v1", StartedAt: day1.Add(9 * time.Hour),
			EndedAt: day1.Add(10 * time.Hour), EventCount: 2, EntryURL: "/home", ExitURL: "/buy"},
		// 单事件会话：入出均 /home，计 1 跳出。
		{SessionID: "s2", AppID: "800800", VisitorID: "v2", StartedAt: day1.Add(11 * time.Hour),
			EndedAt: day1.Add(11 * time.Hour), EventCount: 1, EntryURL: "/home", ExitURL: "/home"},
		// 单事件会话：入出均 /ad。
		{SessionID: "s3", AppID: "800800", VisitorID: "v3", StartedAt: day1.Add(12 * time.Hour),
			EndedAt: day1.Add(12 * time.Hour), EventCount: 1, EntryURL: "/ad", ExitURL: "/ad"},
	}
	for _, sess := range sessions {
		if err := s.InsertSession(ctx, sess); err != nil {
			t.Fatalf("准备会话失败: %v", err)
		}
	}

	entry, total, err := s.GetEntryPages(ctx, "800800", day1, day1, 10, 0)
	if err != nil {
		t.Fatalf("GetEntryPages 失败: %v", err)
	}
	if total != 2 || len(entry) != 2 {
		t.Fatalf("入口页应为 2 个，total=%d rows=%+v", total, entry)
	}
	if entry[0].URL != "/home" || entry[0].Sessions != 2 || entry[0].Bounces != 1 || entry[0].TotalSessions != 3 {
		t.Errorf("入口页 /home 汇总错误: %+v", entry[0])
	}

	exit, total, err := s.GetExitPages(ctx, "800800", day1, day1, 10, 0)
	if err != nil {
		t.Fatalf("GetExitPages 失败: %v", err)
	}
	if total != 3 || len(exit) != 3 {
		t.Fatalf("退出页应为 3 个（/home /buy /ad），total=%d rows=%+v", total, exit)
	}
	// /home 仅 s2 以其退出（s1 退出页为 /buy）；并列 sessions=1 时按 URL 升序。
	if exit[0].URL != "/ad" || exit[0].Sessions != 1 {
		t.Errorf("并列时按 URL 升序，首行应为 /ad: %+v", exit[0])
	}
	byURL := map[string]PageSessionRow{}
	for _, r := range exit {
		byURL[r.URL] = r
	}
	if r := byURL["/home"]; r.Sessions != 1 || r.TotalSessions != 3 {
		t.Errorf("退出页 /home 应为 1 会话（s1 退出页为 /buy）: %+v", r)
	}
	if r := byURL["/buy"]; r.Sessions != 1 {
		t.Errorf("退出页 /buy 应为 1 会话: %+v", r)
	}

	allEntry, _, err := s.GetEntryPages(ctx, "800800", day1, day1, 0, 0)
	if err != nil || len(allEntry) != 2 || allEntry[0].URL != "/home" || allEntry[1].TotalSessions != 3 {
		t.Fatalf("全量入口页或占比分母错误: %+v, %v", allEntry, err)
	}
	allExit, _, err := s.GetExitPages(ctx, "800800", day1, day1, 0, 0)
	if err != nil || len(allExit) != 3 || allExit[0].URL != "/ad" || allExit[1].URL != "/buy" || allExit[2].URL != "/home" || allExit[2].TotalSessions != 3 {
		t.Fatalf("全量退出页排序或分母错误: %+v, %v", allExit, err)
	}

	// 分页：每页 2 条时首页应包含 /home 与次高项。
	paged, total, err := s.GetEntryPages(ctx, "800800", day1, day1, 2, 0)
	if err != nil || total != 2 || len(paged) != 2 {
		t.Errorf("入口页分页错误: total=%d rows=%+v err=%v", total, paged, err)
	}
}
