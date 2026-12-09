package report

import (
	"context"
	"encoding/csv"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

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

type rankingCSVQuerier struct{ stubQuerier }

func rankingRows[T any](limit int, row func(string) T) []T {
	if limit == 0 {
		limit = 123
	}
	out := make([]T, 0, limit)
	for i := 1; i <= limit; i++ {
		out = append(out, row(fmt.Sprintf("/p%03d", i)))
	}
	return out
}

func (q *rankingCSVQuerier) GetPages(_ context.Context, _ string, _, _ time.Time, _ string, limit, _ int) ([]store.PageRow, int, error) {
	return rankingRows(limit, func(url string) store.PageRow { return store.PageRow{URL: url} }), 123, q.err
}

func (q *rankingCSVQuerier) GetEntryPages(_ context.Context, _ string, _, _ time.Time, limit, _ int) ([]store.PageSessionRow, int, error) {
	return rankingRows(limit, func(url string) store.PageSessionRow { return store.PageSessionRow{URL: url} }), 123, q.err
}

func (q *rankingCSVQuerier) GetExitPages(ctx context.Context, app string, from, to time.Time, limit, offset int) ([]store.PageSessionRow, int, error) {
	return q.GetEntryPages(ctx, app, from, to, limit, offset)
}

func TestRankingCSVExportsAllRows(t *testing.T) {
	q := &rankingCSVQuerier{}
	h := &Handler{Service: &Service{DB: q}}
	for path, handle := range map[string]http.HandlerFunc{"pages": h.Pages, "entry-pages": h.EntryPages, "exit-pages": h.ExitPages} {
		t.Run(path, func(t *testing.T) {
			chain := testChain(t, &q.stubQuerier, ownedGetter(), handle)
			base := "/api/v1/reports/" + path + "?app_id=800800&from=2026-11-01&to=2026-11-12"
			for _, paging := range []string{"&page=99&page_size=1", "&page=invalid"} {
				rec := httptest.NewRecorder()
				chain.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, base+"&format=csv"+paging, nil))
				rows, err := csv.NewReader(strings.NewReader(strings.TrimPrefix(rec.Body.String(), string(rune(0xFEFF))))).ReadAll()
				if rec.Code != 200 || err != nil || len(rows) != 124 || rows[1][0] != "/p001" || rows[123][0] != "/p123" {
					t.Errorf("导出应按原顺序包含 123 条，状态=%d，行数=%d，错误=%v", rec.Code, len(rows), err)
				}
			}
			if code, _ := getJSON(t, chain, base+"&page_size=101"); code != 400 {
				t.Errorf("JSON 分页上限未生效: %d", code)
			}
			q.err = errors.New("query failed")
			if code, _ := getJSON(t, chain, base+"&format=csv"); code != 500 {
				t.Errorf("查询失败应返回 JSON 500: %d", code)
			}
			q.err = nil
		})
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
