package store

import (
	"context"
	"time"
)

// OverviewRow 是总览聚合行。
type OverviewRow struct {
	PV       int64
	UV       int64
	IPCount  int64
	Sessions int64
	Bounces  int64
}

// TrendRow 是单日趋势行。
type TrendRow struct {
	Date     time.Time
	PV       int64
	UV       int64
	IPCount  int64
	Sessions int64
	Bounces  int64
}

// PageRow 是页面排行行。
type PageRow struct {
	URL      string
	PV       int64
	UV       int64
	Sessions int64
}

// DeviceRow 是设备维度行。
type DeviceRow struct {
	Dimension string
	Value     string
	PV        int64
	UV        int64
}

// PageSessionRow 是入口/退出页聚合行；
// TotalSessions 为统计窗口内总会话数（供占比计算）。
type PageSessionRow struct {
	URL           string
	Sessions      int64
	Bounces       int64
	TotalSessions int64
}

// GetOverview 汇总日期闭区间内的总览指标；无数据时返回零值。
func (s *Store) GetOverview(ctx context.Context, appID string, from, to time.Time) (OverviewRow, error) {
	var ov OverviewRow
	err := s.pool.QueryRow(ctx, `SELECT COALESCE(SUM(pv),0), COALESCE(SUM(uv),0),
		COALESCE(SUM(ip_count),0), COALESCE(SUM(sessions),0), COALESCE(SUM(bounces),0)
		FROM daily_stats WHERE app_id = $1 AND stat_date BETWEEN $2 AND $3`,
		appID, statDate(from), statDate(to)).
		Scan(&ov.PV, &ov.UV, &ov.IPCount, &ov.Sessions, &ov.Bounces)
	return ov, err
}

// GetTrend 返回日期闭区间内按日升序的趋势。
func (s *Store) GetTrend(ctx context.Context, appID string, from, to time.Time) ([]TrendRow, error) {
	rows, err := s.pool.Query(ctx, `SELECT stat_date, pv, uv, ip_count, sessions, bounces
		FROM daily_stats WHERE app_id = $1 AND stat_date BETWEEN $2 AND $3 ORDER BY stat_date`,
		appID, statDate(from), statDate(to))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []TrendRow
	for rows.Next() {
		var r TrendRow
		if err := rows.Scan(&r.Date, &r.PV, &r.UV, &r.IPCount, &r.Sessions, &r.Bounces); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// GetPages 返回页面排行与去重页面总数，sort 仅允许 pv/uv/sessions。
func (s *Store) GetPages(ctx context.Context, appID string, from, to time.Time, sort string, limit, offset int) ([]PageRow, int, error) {
	order := "SUM(pv)"
	switch sort {
	case "", "pv":
		order = "SUM(pv)"
	case "uv":
		order = "SUM(uv)"
	case "sessions":
		order = "SUM(sessions)"
	default:
		order = "SUM(pv)"
	}
	rows, err := s.pool.Query(ctx, `SELECT url, SUM(pv), SUM(uv), SUM(sessions)
		FROM daily_page_stats WHERE app_id = $1 AND stat_date BETWEEN $2 AND $3
		GROUP BY url ORDER BY `+order+` DESC, url LIMIT NULLIF($4::int, 0) OFFSET $5`,
		appID, statDate(from), statDate(to), limit, offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	var out []PageRow
	for rows.Next() {
		var r PageRow
		if err := rows.Scan(&r.URL, &r.PV, &r.UV, &r.Sessions); err != nil {
			return nil, 0, err
		}
		out = append(out, r)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	if limit == 0 {
		return out, 0, nil
	}
	var total int
	err = s.pool.QueryRow(ctx, `SELECT COUNT(DISTINCT url) FROM daily_page_stats
		WHERE app_id = $1 AND stat_date BETWEEN $2 AND $3`,
		appID, statDate(from), statDate(to)).Scan(&total)
	return out, total, err
}

// GetDevices 返回设备维度汇总行（PV 与 UV；UV 为各日 UV 之和）。
func (s *Store) GetDevices(ctx context.Context, appID string, from, to time.Time) ([]DeviceRow, error) {
	rows, err := s.pool.Query(ctx, `SELECT dimension, value, SUM(pv), SUM(uv)
		FROM daily_device_stats WHERE app_id = $1 AND stat_date BETWEEN $2 AND $3
		GROUP BY dimension, value ORDER BY dimension, SUM(pv) DESC`,
		appID, statDate(from), statDate(to))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []DeviceRow
	for rows.Next() {
		var r DeviceRow
		if err := rows.Scan(&r.Dimension, &r.Value, &r.PV, &r.UV); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// GetEntryPages 返回入口页排行与去重页面总数；会话按开始时刻归属统计窗口。
func (s *Store) GetEntryPages(ctx context.Context, appID string, from, to time.Time, limit, offset int) ([]PageSessionRow, int, error) {
	return getPagesBySessionColumn(ctx, s.pool, "entry_url", appID, from, to, limit, offset)
}

// GetExitPages 返回退出页排行与去重页面总数；会话按开始时刻归属统计窗口。
func (s *Store) GetExitPages(ctx context.Context, appID string, from, to time.Time, limit, offset int) ([]PageSessionRow, int, error) {
	return getPagesBySessionColumn(ctx, s.pool, "exit_url", appID, from, to, limit, offset)
}

// getPagesBySessionColumn 按会话的入口/退出 URL 聚合排行。
// column 只接受内部常量 entry_url / exit_url，绝不拼接外部输入。
// 窗口为 [from 当日 00:00 UTC, to 次日 00:00 UTC)。
func getPagesBySessionColumn(ctx context.Context, db DBTX, column, appID string, from, to time.Time, limit, offset int) ([]PageSessionRow, int, error) {
	start, end := sessionWindow(from, to)
	rows, err := db.Query(ctx, `SELECT `+column+`, COUNT(*) AS sessions,
		COUNT(*) FILTER (WHERE event_count = 1) AS bounces,
		SUM(COUNT(*)) OVER () AS total_sessions
		FROM sessions
		WHERE app_id = $1 AND started_at >= $2 AND started_at < $3
		GROUP BY `+column+` ORDER BY sessions DESC, `+column+` LIMIT NULLIF($4::int, 0) OFFSET $5`,
		appID, start, end, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	var out []PageSessionRow
	for rows.Next() {
		var r PageSessionRow
		if err := rows.Scan(&r.URL, &r.Sessions, &r.Bounces, &r.TotalSessions); err != nil {
			return nil, 0, err
		}
		out = append(out, r)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	if limit == 0 {
		return out, 0, nil
	}
	var total int
	err = db.QueryRow(ctx, `SELECT COUNT(DISTINCT `+column+`) FROM sessions
		WHERE app_id = $1 AND started_at >= $2 AND started_at < $3`,
		appID, start, end).Scan(&total)
	return out, total, err
}

// sessionWindow 将 [from, to] 日期闭区间转为会话开始时刻的半开区间 [start, end)（UTC）。
func sessionWindow(from, to time.Time) (time.Time, time.Time) {
	f := from.UTC()
	start := time.Date(f.Year(), f.Month(), f.Day(), 0, 0, 0, 0, time.UTC)
	t := to.UTC()
	end := time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC).AddDate(0, 0, 1)
	return start, end
}

// SourceRow 是查询区间内一类流量来源的会话数。
type SourceRow struct {
	Kind, Host string
	Sessions   int64
}

// GetSources 汇总已归因来源，并把总会话中的缺额归入未知。
func (s *Store) GetSources(ctx context.Context, appID string, from, to time.Time) ([]SourceRow, error) {
	rows, err := s.pool.Query(ctx, `WITH attributed AS (
   SELECT kind, host, SUM(sessions)::bigint AS sessions FROM daily_source_stats
   WHERE app_id = $1 AND stat_date BETWEEN $2 AND $3 GROUP BY kind, host
 ), missing AS (
   SELECT ((SELECT COALESCE(SUM(sessions),0) FROM daily_stats WHERE app_id = $1 AND stat_date BETWEEN $2 AND $3)
     - (SELECT COALESCE(SUM(sessions),0) FROM attributed))::bigint AS sessions
 ) SELECT kind, host, sessions FROM attributed
 UNION ALL SELECT 'unknown', '', sessions FROM missing WHERE sessions > 0
 ORDER BY sessions DESC, kind, host`, appID, statDate(from), statDate(to))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []SourceRow
	for rows.Next() {
		var r SourceRow
		if err := rows.Scan(&r.Kind, &r.Host, &r.Sessions); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}
