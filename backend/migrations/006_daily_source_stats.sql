ALTER TABLE raw_events
    ADD COLUMN source_kind text NOT NULL DEFAULT '',
    ADD COLUMN source_host text NOT NULL DEFAULT '';

CREATE TABLE daily_source_stats (
    app_id text NOT NULL REFERENCES apps(app_id),
    stat_date date NOT NULL,
    kind text NOT NULL CHECK (kind IN ('external', 'internal', 'direct')),
    host text NOT NULL CHECK ((kind = 'external') = (host <> '')),
    sessions bigint NOT NULL CHECK (sessions > 0),
    PRIMARY KEY (app_id, stat_date, kind, host)
);
