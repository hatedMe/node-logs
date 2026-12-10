-- 004_event_id_per_app.sql：event_id 作用域改为按应用。
-- 原全局主键使跨应用同名 event_id 互相顶掉（静默丢数），也可被恶意预占压制他人统计；
-- 改为 (app_id, event_id) 联合主键后，event_id 仅在应用内唯一。
-- 存量数据已满足全局唯一，故联合主键必然成立。

ALTER TABLE raw_events DROP CONSTRAINT raw_events_pkey;
ALTER TABLE raw_events ADD PRIMARY KEY (app_id, event_id);
