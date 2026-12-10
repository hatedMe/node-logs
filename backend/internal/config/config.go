// Package config 从环境变量加载 Go 服务运行配置。
package config

import (
	"errors"
	"fmt"
	"os"
	"strconv"
	"time"
)

// Config 聚合 HTTP、PostgreSQL、Redis、认证与采集流水线参数。
type Config struct {
	HTTPAddr string

	// LogLevel 是结构化日志级别（debug/info/warn/error）。
	LogLevel string

	// MetricsAddr 是 worker 运维端口（/metrics、/healthz、/readyz）；
	// 为空表示禁用该端口。
	MetricsAddr string
	// MetricsToken 非空时 /metrics 需要 Authorization: Bearer <token>。
	MetricsToken string

	PostgresDSN string

	RedisAddr     string
	RedisPassword string
	RedisDB       int

	JWTSecret string
	JWTTTL    time.Duration

	IPSalt string

	RetentionDays int
	// AggregateRetentionDays 是会话与日去重明细的保留天数；
	// <=0 表示不清理（只清原始事件）。
	AggregateRetentionDays int

	BatchSize    int
	BatchTimeout time.Duration

	SessionTimeout time.Duration

	StreamName       string
	ConsumerGroup    string
	DeadLetterStream string

	TrustProxyHeaders bool

	MaxURLLength int
	// MaxEventAge 是允许的事件时间最早距今时长；<=0 表示不限制。
	MaxEventAge time.Duration

	// RequireCollectSig 为 true 时采集请求必须携带 HMAC 签名。
	RequireCollectSig bool

	// 限流：每秒令牌数与突发容量；rate<=0 表示不限流。
	CollectRateLimit  float64
	CollectBurstLimit int
	AuthRateLimit     float64
	AuthBurstLimit    int

	ReportMaxRangeDays int
	ReportTimeout      time.Duration

	AppCacheTTL time.Duration
}

// ValidateForServer 校验 server 进程的额外必填配置（JWT_SECRET、IP_SALT）。
// Load 本身不强制要求这些，因为 worker 进程不需要它们。
// IP_SALT 故意无默认值：各部署必须独立配置，固定盐会削弱哈希隔离。
func (c Config) ValidateForServer() error {
	if c.JWTSecret == "" {
		return errors.New("config: server 缺少必填配置 JWT_SECRET")
	}
	if c.IPSalt == "" {
		return errors.New("config: server 缺少必填配置 IP_SALT")
	}
	return nil
}

// Load 从环境变量读取配置。DATABASE_URL（或 POSTGRES_DSN 别名）为必填项，
// 其余字段均有面向本地开发的默认值。
func Load() (Config, error) {
	cfg := Config{
		HTTPAddr:               getEnv("HTTP_ADDR", ":8080"),
		LogLevel:               getEnv("LOG_LEVEL", "info"),
		MetricsAddr:            getEnvAllowEmpty("METRICS_ADDR", ":9090"),
		MetricsToken:           os.Getenv("METRICS_TOKEN"),
		PostgresDSN:            firstNonEmpty(os.Getenv("DATABASE_URL"), os.Getenv("POSTGRES_DSN")),
		RedisAddr:              getEnv("REDIS_ADDR", "127.0.0.1:6379"),
		RedisPassword:          os.Getenv("REDIS_PASSWORD"),
		JWTSecret:              os.Getenv("JWT_SECRET"),
		IPSalt:                 os.Getenv("IP_SALT"),
		StreamName:             getEnv("STREAM_NAME", "events:pageviews"),
		ConsumerGroup:          getEnv("CONSUMER_GROUP", "analytics-workers"),
		DeadLetterStream:       getEnv("DEAD_LETTER_STREAM", "events:pageviews:dlq"),
		TrustProxyHeaders:      false,
		RetentionDays:          30,
		AggregateRetentionDays: 0,
		BatchSize:              500,
		BatchTimeout:           2 * time.Second,
		SessionTimeout:         30 * time.Minute,
		JWTTTL:                 2 * time.Hour,
		MaxURLLength:           2048,
		MaxEventAge:            30 * 24 * time.Hour,
		RequireCollectSig:      false,
		CollectRateLimit:       50,
		CollectBurstLimit:      100,
		AuthRateLimit:          5,
		AuthBurstLimit:         10,
		ReportMaxRangeDays:     90,
		ReportTimeout:          5 * time.Second,
		AppCacheTTL:            time.Minute,
	}

	if cfg.PostgresDSN == "" {
		return Config{}, errors.New("config: 缺少必填配置 DATABASE_URL（或 POSTGRES_DSN）")
	}

	var err error
	if cfg.RedisDB, err = getInt("REDIS_DB", cfg.RedisDB); err != nil {
		return Config{}, err
	}
	if cfg.RetentionDays, err = getInt("RETENTION_DAYS", cfg.RetentionDays); err != nil {
		return Config{}, err
	}
	if cfg.AggregateRetentionDays, err = getInt("AGGREGATE_RETENTION_DAYS", cfg.AggregateRetentionDays); err != nil {
		return Config{}, err
	}
	if cfg.BatchSize, err = getInt("BATCH_SIZE", cfg.BatchSize); err != nil {
		return Config{}, err
	}
	if cfg.MaxURLLength, err = getInt("MAX_URL_LENGTH", cfg.MaxURLLength); err != nil {
		return Config{}, err
	}
	if cfg.ReportMaxRangeDays, err = getInt("REPORT_MAX_RANGE_DAYS", cfg.ReportMaxRangeDays); err != nil {
		return Config{}, err
	}
	if cfg.CollectBurstLimit, err = getInt("RATE_LIMIT_COLLECT_BURST", cfg.CollectBurstLimit); err != nil {
		return Config{}, err
	}
	if cfg.AuthBurstLimit, err = getInt("RATE_LIMIT_AUTH_BURST", cfg.AuthBurstLimit); err != nil {
		return Config{}, err
	}
	if cfg.CollectRateLimit, err = getFloat("RATE_LIMIT_COLLECT_RPS", cfg.CollectRateLimit); err != nil {
		return Config{}, err
	}
	if cfg.AuthRateLimit, err = getFloat("RATE_LIMIT_AUTH_RPS", cfg.AuthRateLimit); err != nil {
		return Config{}, err
	}
	if cfg.BatchTimeout, err = getDuration("BATCH_TIMEOUT", cfg.BatchTimeout); err != nil {
		return Config{}, err
	}
	if cfg.SessionTimeout, err = getDuration("SESSION_TIMEOUT", cfg.SessionTimeout); err != nil {
		return Config{}, err
	}
	if cfg.JWTTTL, err = getDuration("JWT_TTL", cfg.JWTTTL); err != nil {
		return Config{}, err
	}
	if cfg.ReportTimeout, err = getDuration("REPORT_TIMEOUT", cfg.ReportTimeout); err != nil {
		return Config{}, err
	}
	if cfg.AppCacheTTL, err = getDuration("APP_CACHE_TTL", cfg.AppCacheTTL); err != nil {
		return Config{}, err
	}
	if cfg.MaxEventAge, err = getDuration("MAX_EVENT_AGE", cfg.MaxEventAge); err != nil {
		return Config{}, err
	}
	if cfg.TrustProxyHeaders, err = getBool("TRUST_PROXY_HEADERS", cfg.TrustProxyHeaders); err != nil {
		return Config{}, err
	}
	if cfg.RequireCollectSig, err = getBool("REQUIRE_COLLECT_SIG", cfg.RequireCollectSig); err != nil {
		return Config{}, err
	}

	return cfg, nil
}

func getEnv(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

// getEnvAllowEmpty 与 getEnv 相同，但变量显式设为空时返回空（用于可禁用的开关型地址）。
func getEnvAllowEmpty(key, def string) string {
	if v, ok := os.LookupEnv(key); ok {
		return v
	}
	return def
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if v != "" {
			return v
		}
	}
	return ""
}

func getInt(key string, def int) (int, error) {
	raw := os.Getenv(key)
	if raw == "" {
		return def, nil
	}
	v, err := strconv.Atoi(raw)
	if err != nil {
		return 0, fmt.Errorf("config: 环境变量 %s=%q 不是合法整数: %w", key, raw, err)
	}
	return v, nil
}

func getDuration(key string, def time.Duration) (time.Duration, error) {
	raw := os.Getenv(key)
	if raw == "" {
		return def, nil
	}
	v, err := time.ParseDuration(raw)
	if err != nil {
		return 0, fmt.Errorf("config: 环境变量 %s=%q 不是合法时长: %w", key, raw, err)
	}
	return v, nil
}

func getBool(key string, def bool) (bool, error) {
	raw := os.Getenv(key)
	if raw == "" {
		return def, nil
	}
	v, err := strconv.ParseBool(raw)
	if err != nil {
		return false, fmt.Errorf("config: 环境变量 %s=%q 不是合法布尔值: %w", key, raw, err)
	}
	return v, nil
}

func getFloat(key string, def float64) (float64, error) {
	raw := os.Getenv(key)
	if raw == "" {
		return def, nil
	}
	v, err := strconv.ParseFloat(raw, 64)
	if err != nil {
		return 0, fmt.Errorf("config: 环境变量 %s=%q 不是合法数字: %w", key, raw, err)
	}
	return v, nil
}
