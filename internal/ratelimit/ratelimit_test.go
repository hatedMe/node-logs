package ratelimit

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestAllowBurstThenRefill(t *testing.T) {
	at := time.Date(2026, 11, 12, 10, 0, 0, 0, time.UTC)
	l := New(1, 3)
	l.now = func() time.Time { return at }

	for i := 0; i < 3; i++ {
		if !l.Allow("ip-1") {
			t.Fatalf("突发额度内第 %d 次应放行", i+1)
		}
	}
	if l.Allow("ip-1") {
		t.Fatal("超出突发额度应限流")
	}
	// 不同 key 独立计数。
	if !l.Allow("ip-2") {
		t.Fatal("其他 key 不应受影响")
	}
	// 1 秒后恢复 1 个令牌。
	l.now = func() time.Time { return at.Add(time.Second) }
	if !l.Allow("ip-1") {
		t.Fatal("按速率补充令牌后应放行")
	}
	if l.Allow("ip-1") {
		t.Fatal("令牌不应超过补充速率")
	}
}

func TestDisabledAllowsAll(t *testing.T) {
	l := New(0, 10)
	for i := 0; i < 100; i++ {
		if !l.Allow("ip-1") {
			t.Fatal("rate<=0 时应禁用限流")
		}
	}
}

func TestGCEvictsIdleBuckets(t *testing.T) {
	at := time.Date(2026, 11, 12, 10, 0, 0, 0, time.UTC)
	l := New(1, 3)
	l.now = func() time.Time { return at }
	l.Allow("ip-old")

	// 闲置超过清理周期后，旧桶应被回收。
	l.now = func() time.Time { return at.Add(2 * time.Minute) }
	l.Allow("ip-new")
	l.mu.Lock()
	defer l.mu.Unlock()
	if _, ok := l.buckets["ip-old"]; ok {
		t.Error("闲置桶应被清理")
	}
}

func TestMiddleware429(t *testing.T) {
	l := New(1, 1)
	next := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})
	h := l.Middleware(func(r *http.Request) string { return r.RemoteAddr }, next)

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/", nil))
	if rec.Code != http.StatusNoContent {
		t.Fatalf("首次请求应放行，实际 %d", rec.Code)
	}
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/", nil))
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("超限应返回 429，实际 %d", rec.Code)
	}
}
