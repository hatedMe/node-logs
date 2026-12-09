package collector

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strconv"
	"testing"
	"time"

	"github.com/hatedMe/node-logs/internal/store"
)

type fakeSecrets struct {
	secret string
	err    error
}

func (f *fakeSecrets) SecretFor(_ context.Context, _ string) (string, error) {
	if f.err != nil {
		return "", f.err
	}
	return f.secret, nil
}

func signedEvent(sig, ts string) store.RawEvent {
	e := store.RawEvent{AppID: "800800", EventID: "evt-1", Extra: map[string]string{}}
	if sig != "" {
		e.Extra["sig"] = sig
	}
	if ts != "" {
		e.Extra["ts"] = ts
	}
	return e
}

func TestSignatureVerifierAcceptsValid(t *testing.T) {
	at := time.Date(2026, 11, 12, 10, 0, 0, 0, time.UTC)
	v := &SignatureVerifier{Required: true, Now: func() time.Time { return at }}
	ts := "1794477600"
	e := signedEvent(Sign("sk-1", "800800", "evt-1", ts), ts)

	if err := v.Verify(e, "sk-1"); err != nil {
		t.Fatalf("合法签名应通过，实际错误: %v", err)
	}
	if err := v.Verify(e, "wrong-key"); !errors.Is(err, ErrInvalidSignature) {
		t.Fatalf("密钥不符应返回 ErrInvalidSignature，实际为 %v", err)
	}
}

func TestSignatureVerifierRejectsTampered(t *testing.T) {
	at := time.Date(2026, 11, 12, 10, 0, 0, 0, time.UTC)
	v := &SignatureVerifier{Required: true, Now: func() time.Time { return at }}
	ts := "1794477600"

	// event_id 被篡改：签名原文覆盖 app_id:event_id:ts。
	e := signedEvent(Sign("sk-1", "800800", "evt-1", ts), ts)
	e.EventID = "evt-2"
	if err := v.Verify(e, "sk-1"); !errors.Is(err, ErrInvalidSignature) {
		t.Fatalf("篡改事件应校验失败，实际为 %v", err)
	}
}

func TestSignatureVerifierRejectsStaleTS(t *testing.T) {
	at := time.Date(2026, 11, 12, 10, 0, 0, 0, time.UTC)
	v := &SignatureVerifier{Required: true, Now: func() time.Time { return at }}

	oldTS := strconvI64(at.Add(-10 * time.Minute).Unix())
	e := signedEvent(Sign("sk-1", "800800", "evt-1", oldTS), oldTS)
	if err := v.Verify(e, "sk-1"); err == nil {
		t.Fatal("超出新鲜度窗口的签名应失败，实际为 nil")
	}
	futureTS := strconvI64(at.Add(10 * time.Minute).Unix())
	e = signedEvent(Sign("sk-1", "800800", "evt-1", futureTS), futureTS)
	if err := v.Verify(e, "sk-1"); err == nil {
		t.Fatal("超前过多的签名应失败，实际为 nil")
	}
}

func TestSignatureVerifierOptionalMode(t *testing.T) {
	v := &SignatureVerifier{Required: false}
	// 未携带签名且非强制模式：兼容浏览器 SDK，直接放行。
	if err := v.Verify(signedEvent("", ""), "sk-1"); err != nil {
		t.Fatalf("非强制模式下无签名应放行，实际错误: %v", err)
	}
	// 携带了签名就必须校验通过。
	bad := signedEvent("deadbeef", strconvI64(time.Now().Unix()))
	if err := v.Verify(bad, "sk-1"); !errors.Is(err, ErrInvalidSignature) {
		t.Fatalf("携带错误签名应失败，实际为 %v", err)
	}
}

func TestSignatureVerifierRequiredModeMissing(t *testing.T) {
	v := &SignatureVerifier{Required: true}
	if err := v.Verify(signedEvent("", ""), "sk-1"); !errors.Is(err, ErrMissingSignature) {
		t.Fatalf("强制模式缺少签名应返回 ErrMissingSignature，实际为 %v", err)
	}
}

func TestCollectSignatureEnforced(t *testing.T) {
	pub := &fakePublisher{}
	apps := &fakeApps{}
	h := testHandler(pub, apps)
	h.Signatures = &SignatureVerifier{Required: true}
	h.Secrets = &fakeSecrets{secret: "sk-1"}
	ts := strconvI64(time.Now().Unix())

	// 缺签名：403，不入队。
	rec := httptest.NewRecorder()
	h.Collect(rec, httptest.NewRequest(http.MethodGet,
		"/pingd/front/web?pvid=800800&uvmark=u1&url=/home&event_id=evt-1&ts="+ts, nil))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("强制签名下缺少签名应为 403，实际 %d", rec.Code)
	}
	if len(pub.events) != 0 {
		t.Fatalf("校验失败不应入队，实际 %d 条", len(pub.events))
	}

	// 合法签名：204 且入队。
	sig := Sign("sk-1", "800800", "evt-1", ts)
	rec = httptest.NewRecorder()
	h.Collect(rec, httptest.NewRequest(http.MethodGet,
		"/pingd/front/web?pvid=800800&uvmark=u1&url=/home&event_id=evt-1&ts="+ts+"&sig="+sig, nil))
	if rec.Code != http.StatusNoContent {
		t.Fatalf("合法签名应返回 204，实际 %d：%s", rec.Code, rec.Body.String())
	}
	if len(pub.events) != 1 {
		t.Fatalf("合法签名应入队 1 条，实际 %d 条", len(pub.events))
	}
}

func TestCollectSignatureOptionalPassesThrough(t *testing.T) {
	pub := &fakePublisher{}
	h := testHandler(pub, &fakeApps{})
	h.Signatures = &SignatureVerifier{Required: false}
	h.Secrets = &fakeSecrets{secret: "sk-1"}

	rec := httptest.NewRecorder()
	h.Collect(rec, httptest.NewRequest(http.MethodGet,
		"/pingd/front/web?pvid=800800&uvmark=u1&url=/home&event_id=evt-1", nil))
	if rec.Code != http.StatusNoContent {
		t.Fatalf("非强制模式无签名应放行，实际 %d", rec.Code)
	}
}

func strconvI64(v int64) string {
	return strconv.FormatInt(v, 10)
}
