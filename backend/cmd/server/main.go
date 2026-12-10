// Command server 启动 Go 采集与 API 服务。
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"

	"github.com/hatedMe/node-logs/internal/app"
	"github.com/hatedMe/node-logs/internal/auth"
	"github.com/hatedMe/node-logs/internal/collector"
	"github.com/hatedMe/node-logs/internal/config"
	"github.com/hatedMe/node-logs/internal/health"
	"github.com/hatedMe/node-logs/internal/httpx"
	"github.com/hatedMe/node-logs/internal/logging"
	"github.com/hatedMe/node-logs/internal/metrics"
	"github.com/hatedMe/node-logs/internal/queue"
	"github.com/hatedMe/node-logs/internal/ratelimit"
	"github.com/hatedMe/node-logs/internal/report"
	"github.com/hatedMe/node-logs/internal/store"
)

func main() {
	if err := run(); err != nil {
		slog.Error("server 退出", "err", err)
		os.Exit(1)
	}
}

func run() error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	logger, err := logging.New(cfg.LogLevel)
	if err != nil {
		return err
	}
	slog.SetDefault(logger)

	if err := cfg.ValidateForServer(); err != nil {
		return err
	}

	ctx := context.Background()
	db, err := store.New(ctx, cfg.PostgresDSN)
	if err != nil {
		return err
	}
	defer db.Close()
	if err := db.Migrate(ctx); err != nil {
		return err
	}

	producer, err := queue.NewStreamProducer(cfg.RedisAddr, cfg.RedisPassword, cfg.RedisDB, cfg.StreamName, 2*time.Second)
	if err != nil {
		return err
	}
	defer func() { _ = producer.Close() }()

	appCache := collector.NewCachingAppValidator(db, cfg.AppCacheTTL)
	collect := &collector.CollectorHandler{
		Normalizer: &collector.EventNormalizer{
			IPSalt:            cfg.IPSalt,
			TrustProxyHeaders: cfg.TrustProxyHeaders,
			MaxEventAge:       cfg.MaxEventAge,
		},
		Validator: collector.Validator{MaxURLLength: cfg.MaxURLLength},
		Apps:      appCache,
		// 采集签名：携带签名必须校验通过，无签名默认放行（浏览器 SDK）；
		// REQUIRE_COLLECT_SIG=true 时强制全部请求签名。
		Signatures:     &collector.SignatureVerifier{Required: cfg.RequireCollectSig},
		Secrets:        appCache,
		Publisher:      producer,
		PublishTimeout: 2 * time.Second,
	}
	appHandler := &app.Handler{Service: &app.Service{
		Store:     db,
		JWTSecret: cfg.JWTSecret,
		JWTTTL:    cfg.JWTTTL,
	}}
	reportHandler := &report.Handler{
		Service: &report.Service{DB: db, MaxRangeDays: cfg.ReportMaxRangeDays},
		Timeout: cfg.ReportTimeout,
	}

	// 可观测性：就绪探测依赖 PG/Redis；指标抓取时实时查询队列长度与连接池。
	reg := metrics.New()
	reg.QueueLen = producer.Len
	reg.DBStats = db.PoolStats
	healthH := &health.Handler{PG: db, Redis: producer}

	router := newRouter(routerDeps{
		collect:      collect,
		apps:         appHandler,
		reports:      reportHandler,
		db:           db,
		jwtSecret:    cfg.JWTSecret,
		health:       healthH,
		reg:          reg,
		trustProxy:   cfg.TrustProxyHeaders,
		collectRL:    ratelimit.New(cfg.CollectRateLimit, cfg.CollectBurstLimit),
		authRL:       ratelimit.New(cfg.AuthRateLimit, cfg.AuthBurstLimit),
		metricsToken: cfg.MetricsToken,
	})

	// 先监听再服务：端口占用等绑定失败必须以非零退出码失败，
	// 不允许走完清理流程后返回 nil。
	ln, err := net.Listen("tcp", cfg.HTTPAddr)
	if err != nil {
		return fmt.Errorf("server: 监听 %s 失败: %w", cfg.HTTPAddr, err)
	}
	srv := &http.Server{
		Addr:              cfg.HTTPAddr,
		Handler:           router,
		ReadHeaderTimeout: 5 * time.Second,
		// 防慢速读/写与连接耗尽：采集请求体上限 1MB，报表查询另有 5 秒上下文超时。
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 30 * time.Second,
		IdleTimeout:  60 * time.Second,
	}

	serveErr := make(chan error, 1)
	go func() {
		logger.Info("server 启动", "addr", cfg.HTTPAddr)
		if err := srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Error("http 服务异常退出", "err", err)
			serveErr <- err
		}
	}()

	sigCtx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	select {
	case <-sigCtx.Done():
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		return srv.Shutdown(shutdownCtx)
	case err := <-serveErr:
		// Serve 异常退出同样走清理，但必须把故障带回 main（非零退出码）。
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_ = srv.Shutdown(shutdownCtx)
		return err
	}
}

// routerDeps 是 newRouter 的装配依赖；h/reg 为 nil 时不挂载对应运维路由。
type routerDeps struct {
	collect   *collector.CollectorHandler
	apps      *app.Handler
	reports   *report.Handler
	db        *store.Store
	jwtSecret string
	health    *health.Handler
	reg       *metrics.Registry

	trustProxy bool
	// collectRL/authRL 为 nil 或未启用时限流跳过。
	collectRL    *ratelimit.Limiter
	authRL       *ratelimit.Limiter
	metricsToken string
}

// newRouter 组装全部 HTTP 路由。
func newRouter(d routerDeps) *chi.Mux {
	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	// 注意：不使用 RealIP 中间件。客户端 IP 由采集器按 TRUST_PROXY_HEADERS
	// 配置显式解析，默认不信任 X-Forwarded-For 等代理头（见任务 3）。
	r.Use(middleware.Recoverer)

	if d.health != nil {
		r.Get("/healthz", d.health.Live)
		r.Get("/readyz", d.health.Ready)
	} else {
		r.Get("/healthz", func(w http.ResponseWriter, _ *http.Request) {
			httpx.WriteSuccess(w, map[string]string{"status": "ok"})
		})
	}
	if d.reg != nil {
		r.Get("/metrics", metrics.Protect(d.metricsToken, d.reg.Handler()).ServeHTTP)
	}

	// 限流键与采集器取 IP 规则一致：默认只信任连接地址。
	ipKey := func(r *http.Request) string { return collector.ClientIP(r, d.trustProxy) }
	collectMW := limitMiddleware(d.collectRL, ipKey)
	authMW := limitMiddleware(d.authRL, ipKey)

	collected := http.HandlerFunc(d.collect.Collect)
	if d.reg != nil {
		collected = observeCollect(d.reg, collected)
	}
	// 兼容旧版 JS SDK 的上报路径。
	r.With(collectMW).Get("/pingd/front/web", collected.ServeHTTP)
	r.With(collectMW).Post("/pingd/front/web", collected.ServeHTTP)
	// 新 SDK 上报路径。
	r.With(collectMW).Get("/api/v1/collect", collected.ServeHTTP)
	r.With(collectMW).Post("/api/v1/collect", collected.ServeHTTP)

	// 注册登录（公开，限流防暴力破解）。
	r.With(authMW).Post("/api/v1/auth/register", d.apps.Register)
	r.With(authMW).Post("/api/v1/auth/login", d.apps.Login)
	// 应用管理（需登录）。
	r.With(func(next http.Handler) http.Handler {
		return auth.AuthMiddleware(d.jwtSecret, next)
	}).Post("/api/v1/apps", d.apps.CreateApp)

	// 报表（需登录 + 应用属主）。
	r.Route("/api/v1/reports", func(r chi.Router) {
		r.Use(func(next http.Handler) http.Handler {
			return auth.AuthMiddleware(d.jwtSecret, next)
		})
		r.Use(func(next http.Handler) http.Handler {
			return auth.RequireAppOwner(d.db, next)
		})
		r.Get("/overview", d.reports.Overview)
		r.Get("/trend", d.reports.Trend)
		r.Get("/pages", d.reports.Pages)
		r.Get("/devices", d.reports.Devices)
		r.Get("/entry-pages", d.reports.EntryPages)
		r.Get("/exit-pages", d.reports.ExitPages)
		r.Get("/sources", d.reports.Sources)
	})
	return r
}

// limitMiddleware 返回限流中间件；限流器未启用时原样放行。
func limitMiddleware(l *ratelimit.Limiter, keyFn func(*http.Request) string) func(http.Handler) http.Handler {
	if l == nil || !l.Enabled() {
		return func(next http.Handler) http.Handler { return next }
	}
	return func(next http.Handler) http.Handler { return l.Middleware(keyFn, next) }
}

// statusWriter 记录 handler 写出的状态码，供指标统计使用。
type statusWriter struct {
	http.ResponseWriter
	status int
}

func (w *statusWriter) WriteHeader(status int) {
	w.status = status
	w.ResponseWriter.WriteHeader(status)
}

// observeCollect 记录采集请求的状态码分布。
func observeCollect(reg *metrics.Registry, next http.Handler) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		sw := &statusWriter{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(sw, r)
		reg.ObserveCollect(sw.status)
	}
}
