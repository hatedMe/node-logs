-- 005_device_uv.sql：设备维度 UV 支撑。
-- daily_device_stats 原先只累计 PV；新增 uv 列与日去重表，
-- 按 (应用, 日, 维度, 取值, 访客) 去重后累计当日 UV。

CREATE TABLE IF NOT EXISTS daily_device_visitors (
    app_id     TEXT NOT NULL,
    stat_date  DATE NOT NULL,
    dimension  TEXT NOT NULL,
    value      TEXT NOT NULL,
    visitor_id TEXT NOT NULL,
    PRIMARY KEY (app_id, stat_date, dimension, value, visitor_id)
);

ALTER TABLE daily_device_stats ADD COLUMN IF NOT EXISTS uv BIGINT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_daily_device_visitors_date ON daily_device_visitors (stat_date);
