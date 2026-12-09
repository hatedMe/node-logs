package report

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/hatedMe/node-logs/internal/auth"
	"github.com/hatedMe/node-logs/internal/httpx"
)

// Handler 是报表 HTTP 入口；必须串联在认证与应用属主中间件之后。
type Handler struct {
	Service *Service
	// Timeout 是单次查询超时；<=0 时默认为 5 秒。
	Timeout time.Duration
}

func (h *Handler) timeout() time.Duration {
	if h.Timeout <= 0 {
		return 5 * time.Second
	}
	return h.Timeout
}

func (h *Handler) appID(w http.ResponseWriter, r *http.Request) (string, context.Context, context.CancelFunc) {
	app := auth.AppFromContext(r.Context())
	if app == nil {
		httpx.WriteError(w, http.StatusUnauthorized, "缺少登录 token")
		return "", nil, func() {}
	}
	ctx, cancel := context.WithTimeout(r.Context(), h.timeout())
	return app.AppID, ctx, cancel
}

// wantCSV 判断请求是否要求 CSV 导出（format=csv）。
func wantCSV(r *http.Request) bool { return r.URL.Query().Get("format") == "csv" }

// pageParams 解析 page/page_size 查询参数。
func pageParams(w http.ResponseWriter, r *http.Request) (int, int, bool) {
	q := r.URL.Query()
	page, err := atoiOr(q.Get("page"), 1)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "page 非法")
		return 0, 0, false
	}
	pageSize, err := atoiOr(q.Get("page_size"), 20)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "page_size 非法")
		return 0, 0, false
	}
	return page, pageSize, true
}

// Overview 处理 GET /api/v1/reports/overview；format=csv 时导出 CSV。
func (h *Handler) Overview(w http.ResponseWriter, r *http.Request) {
	appID, ctx, cancel := h.appID(w, r)
	if appID == "" {
		return
	}
	defer cancel()
	q := r.URL.Query()
	res, err := h.Service.Overview(ctx, appID, q.Get("from"), q.Get("to"))
	if err != nil {
		writeReportError(w, err)
		return
	}
	if wantCSV(r) {
		writeCSV(w, "overview", res.AppID, res.From, res.To,
			[]string{"app_id", "from", "to", "pv", "uv", "ip_count", "sessions", "bounces", "bounce_rate"},
			overviewCSVRows(res))
		return
	}
	httpx.WriteSuccess(w, res)
}

// Trend 处理 GET /api/v1/reports/trend；format=csv 时导出 CSV。
func (h *Handler) Trend(w http.ResponseWriter, r *http.Request) {
	appID, ctx, cancel := h.appID(w, r)
	if appID == "" {
		return
	}
	defer cancel()
	q := r.URL.Query()
	res, err := h.Service.Trend(ctx, appID, q.Get("from"), q.Get("to"))
	if err != nil {
		writeReportError(w, err)
		return
	}
	if wantCSV(r) {
		writeCSV(w, "trend", appID, q.Get("from"), q.Get("to"),
			[]string{"date", "pv", "uv", "ip_count", "sessions", "bounce_rate"},
			trendCSVRows(res))
		return
	}
	httpx.WriteSuccess(w, res)
}

// Pages 处理 GET /api/v1/reports/pages；format=csv 时导出全部页（忽略分页）。
func (h *Handler) Pages(w http.ResponseWriter, r *http.Request) {
	appID, ctx, cancel := h.appID(w, r)
	if appID == "" {
		return
	}
	defer cancel()
	q := r.URL.Query()
	if wantCSV(r) {
		items, err := h.Service.ExportPages(ctx, appID, q.Get("from"), q.Get("to"), q.Get("sort"))
		if err != nil {
			writeReportError(w, err)
			return
		}
		writeCSV(w, "pages", appID, q.Get("from"), q.Get("to"),
			[]string{"url", "pv", "uv", "sessions"}, pagesCSVRows(items))
		return
	}
	page, pageSize, ok := pageParams(w, r)
	if !ok {
		return
	}
	res, err := h.Service.Pages(ctx, appID, q.Get("from"), q.Get("to"), q.Get("sort"), page, pageSize)
	if err != nil {
		writeReportError(w, err)
		return
	}
	httpx.WriteSuccess(w, res)
}

// Devices 处理 GET /api/v1/reports/devices；format=csv 时导出 CSV。
func (h *Handler) Devices(w http.ResponseWriter, r *http.Request) {
	appID, ctx, cancel := h.appID(w, r)
	if appID == "" {
		return
	}
	defer cancel()
	q := r.URL.Query()
	res, err := h.Service.Devices(ctx, appID, q.Get("from"), q.Get("to"))
	if err != nil {
		writeReportError(w, err)
		return
	}
	if wantCSV(r) {
		writeCSV(w, "devices", appID, q.Get("from"), q.Get("to"),
			[]string{"dimension", "value", "pv", "uv"}, devicesCSVRows(res))
		return
	}
	httpx.WriteSuccess(w, res)
}

// EntryPages 处理 GET /api/v1/reports/entry-pages；format=csv 时导出全部页。
func (h *Handler) EntryPages(w http.ResponseWriter, r *http.Request) {
	appID, ctx, cancel := h.appID(w, r)
	if appID == "" {
		return
	}
	defer cancel()
	q := r.URL.Query()
	if wantCSV(r) {
		items, err := h.Service.ExportEntryPages(ctx, appID, q.Get("from"), q.Get("to"))
		if err != nil {
			writeReportError(w, err)
			return
		}
		writeCSV(w, "entry-pages", appID, q.Get("from"), q.Get("to"),
			[]string{"url", "sessions", "bounces", "bounce_rate", "share"}, entryCSVRows(items))
		return
	}
	page, pageSize, ok := pageParams(w, r)
	if !ok {
		return
	}
	res, err := h.Service.EntryPages(ctx, appID, q.Get("from"), q.Get("to"), page, pageSize)
	if err != nil {
		writeReportError(w, err)
		return
	}
	httpx.WriteSuccess(w, res)
}

// ExitPages 处理 GET /api/v1/reports/exit-pages；format=csv 时导出全部页。
func (h *Handler) ExitPages(w http.ResponseWriter, r *http.Request) {
	appID, ctx, cancel := h.appID(w, r)
	if appID == "" {
		return
	}
	defer cancel()
	q := r.URL.Query()
	if wantCSV(r) {
		items, err := h.Service.ExportExitPages(ctx, appID, q.Get("from"), q.Get("to"))
		if err != nil {
			writeReportError(w, err)
			return
		}
		writeCSV(w, "exit-pages", appID, q.Get("from"), q.Get("to"),
			[]string{"url", "sessions", "share"}, exitCSVRows(items))
		return
	}
	page, pageSize, ok := pageParams(w, r)
	if !ok {
		return
	}
	res, err := h.Service.ExitPages(ctx, appID, q.Get("from"), q.Get("to"), page, pageSize)
	if err != nil {
		writeReportError(w, err)
		return
	}
	httpx.WriteSuccess(w, res)
}

// Sources 处理 GET /api/v1/reports/sources。
func (h *Handler) Sources(w http.ResponseWriter, r *http.Request) {
	appID, ctx, cancel := h.appID(w, r)
	if appID == "" {
		return
	}
	defer cancel()
	q := r.URL.Query()
	items, err := h.Service.Sources(ctx, appID, q.Get("from"), q.Get("to"))
	if err != nil {
		writeReportError(w, err)
		return
	}
	httpx.WriteSuccess(w, items)
}

func atoiOr(raw string, def int) (int, error) {
	if raw == "" {
		return def, nil
	}
	return strconv.Atoi(raw)
}

func writeReportError(w http.ResponseWriter, err error) {
	var rerr *Error
	if errors.As(err, &rerr) {
		httpx.WriteError(w, rerr.Code, rerr.Msg)
		return
	}
	httpx.WriteError(w, http.StatusInternalServerError, "服务器内部错误")
}
