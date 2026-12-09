-- 003_purge_indexes.sql：留存清理所需的索引修正。
-- PurgeRawEvents 按 event_time 删除，原 idx_raw_events_received 建在 received_at 上，
-- 对清理查询无效，改为 event_time 索引；会话与日去重表补清理索引（配合 AGGREGATE_RETENTION_DAYS）。

DROP INDEX IF EXISTS idx_raw_events_received;
CREATE INDEX IF NOT EXISTS idx_raw_events_event_time ON raw_events (event_time);

CREATE INDEX IF NOT EXISTS idx_sessions_started ON sessions (started_at);

CREATE INDEX IF NOT EXISTS idx_daily_visitors_date ON daily_visitors (stat_date);
CREATE INDEX IF NOT EXISTS idx_daily_ips_date ON daily_ips (stat_date);
CREATE INDEX IF NOT EXISTS idx_daily_page_visitors_date ON daily_page_visitors (stat_date);
CREATE INDEX IF NOT EXISTS idx_daily_page_sessions_date ON daily_page_sessions (stat_date);
