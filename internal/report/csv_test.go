package report

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/hatedMe/node-logs/internal/store"
)

func TestOverviewCSVDelivery(t *testing.T) {
	q := &stubQuerier{overview: store.OverviewRow{PV: 10, UV: 5, IPCount: 4, Sessions: 2, Bounces: 1}}
	h := &Handler{Service: testService(q)}
	chain := testChain(t, q, ownedGetter(), h.Overview)

	req := httptest.NewRequest(http.MethodGet,
		"/api/v1/reports/overview?app_id=800800&from=2026-11-01&to=2026-11-12&format=csv", nil)
	rec := httptest.NewRecorder()
	chain.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("CSV 导出应为 200，实际 %d", rec.Code)
	}
	if ct := rec.Header().Get("Content-Type"); !strings.Contains(ct, "text/csv") {
		t.Errorf("Content-Type 应为 text/csv，实际 %q", ct)
	}
	if cd := rec.Header().Get("Content-Disposition"); !strings.Contains(cd, "attachment") {
		t.Errorf("应为附件下载，实际 %q", cd)
	}
	body := rec.Body.String()
	if !strings.HasPrefix(body, "\uFEFF") {
		t.Error("CSV 应带 UTF-8 BOM（Excel 兼容）")
	}
	for _, want := range []string{"app_id", "pv", "bounce_rate", "800800", "10", "0.5000"} {
		if !strings.Contains(body, want) {
			t.Errorf("CSV 内容应包含 %q，实际为:\n%s", want, body)
		}
	}
}

func TestTrendCSVIncludesMissingDay(t *testing.T) {
	q := &stubQuerier{}
	h := &Handler{Service: testService(q)}
	chain := testChain(t, q, ownedGetter(), h.Trend)
	req := httptest.NewRequest(http.MethodGet,
		"/api/v1/reports/trend?app_id=800800&from=2027-01-01&to=2027-01-01&format=csv", nil)
	rec := httptest.NewRecorder()
	chain.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "\n2027-01-01,0,0,0,0,\n") {
		t.Fatalf("缺失日期应导出零计数和空跳出率，实际 %d: %q", rec.Code, rec.Body.String())
	}
}

func TestEntryPagesCSVDelivery(t *testing.T) {
	q := &stubQuerier{
		entry:    []store.PageSessionRow{{URL: "/home", Sessions: 4, Bounces: 1, TotalSessions: 10}},
		entryTot: 1,
	}
	h := &Handler{Service: testService(q)}
	chain := testChain(t, q, ownedGetter(), h.EntryPages)

	// JSON 模式先验证端点可用。
	code, body := getJSON(t, chain, "/api/v1/reports/entry-pages?app_id=800800&from=2026-11-01&to=2026-11-12")
	if code != http.StatusOK {
		t.Fatalf("入口页 JSON 应为 200，实际 %d：%v", code, body)
	}

	req := httptest.NewRequest(http.MethodGet,
		"/api/v1/reports/entry-pages?app_id=800800&from=2026-11-01&to=2026-11-12&format=csv", nil)
	rec := httptest.NewRecorder()
	chain.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("入口页 CSV 应为 200，实际 %d", rec.Code)
	}
	for _, want := range []string{"url", "sessions", "share", "/home", "0.4000"} {
		if !strings.Contains(rec.Body.String(), want) {
			t.Errorf("入口页 CSV 应包含 %q，实际为:\n%s", want, rec.Body.String())
		}
	}
}

func TestExitPagesJSON(t *testing.T) {
	q := &stubQuerier{
		exit:    []store.PageSessionRow{{URL: "/home", Sessions: 4, TotalSessions: 10}},
		exitTot: 1,
	}
	h := &Handler{Service: testService(q)}
	chain := testChain(t, q, ownedGetter(), h.ExitPages)

	code, body := getJSON(t, chain, "/api/v1/reports/exit-pages?app_id=800800&from=2026-11-01&to=2026-11-12&page=1&page_size=20")
	if code != http.StatusOK {
		t.Fatalf("退出页应为 200，实际 %d：%v", code, body)
	}
	data, _ := body["data"].(map[string]any)
	if data == nil || data["total"] != float64(1) {
		t.Errorf("退出页响应错误: %v", body)
	}
}

func TestChainRejectsOtherOwner(t *testing.T) {
	// 冒烟：属主校验在 CSV/JSON 之前生效。
	q := &stubQuerier{}
	h := &Handler{Service: testService(q)}
	notOwner := &stubAppGetter{app: &store.App{AppID: "800800", Username: "bob", Status: "active"}}
	chain := testChain(t, q, notOwner, h.ExitPages)

	code, _ := getJSON(t, chain, "/api/v1/reports/exit-pages?app_id=800800&from=2026-11-01&to=2026-11-12")
	if code != http.StatusForbidden {
		t.Fatalf("非属主应为 403，实际 %d", code)
	}
}
