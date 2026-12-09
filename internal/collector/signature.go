package collector

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/hatedMe/node-logs/internal/store"
)

// 采集签名约定（可选启用，面向服务端/移动端上报方）：
//
//	ts  = Unix 秒（必带）
//	sig = hex(HMAC-SHA256(secret_key, app_id + ":" + event_id + ":" + ts))
//
// ts/sig 走与普通参数相同的合并通道，未消费时存入事件 Extra。
// 浏览器 SDK 无法保密 secret_key，不必签名；防刷量靠限流与应用停用。

// ErrMissingSignature 表示强制签名模式下请求未携带签名。
var ErrMissingSignature = errors.New("collector: 缺少采集签名")

// ErrInvalidSignature 表示签名校验未通过。
var ErrInvalidSignature = errors.New("collector: 采集签名无效")

// SignatureVerifier 校验采集请求的 HMAC 签名。
type SignatureVerifier struct {
	// Required 为 true 时所有采集请求必须携带合法签名。
	Required bool
	// MaxSkew 是 ts 与服务端时间允许的最大偏差；<=0 时默认为 5 分钟。
	MaxSkew time.Duration
	// Now 返回服务端当前时间；测试可注入固定时钟。
	Now func() time.Time
}

func (v *SignatureVerifier) maxSkew() time.Duration {
	if v.MaxSkew <= 0 {
		return 5 * time.Minute
	}
	return v.MaxSkew
}

func (v *SignatureVerifier) now() time.Time {
	if v.Now != nil {
		return v.Now()
	}
	return time.Now()
}

// Verify 校验事件签名；secret 为应用的 secret_key。
// 签名缺失且非强制模式时放行（兼容浏览器 SDK）。
func (v *SignatureVerifier) Verify(e store.RawEvent, secret string) error {
	sig := strings.TrimSpace(e.Extra["sig"])
	ts := strings.TrimSpace(e.Extra["ts"])
	if sig == "" {
		if v.Required {
			return ErrMissingSignature
		}
		return nil
	}
	if ts == "" {
		return errors.New("collector: 签名请求缺少 ts")
	}
	if secret == "" {
		return errors.New("collector: 应用未配置签名密钥")
	}
	secs, err := strconv.ParseInt(ts, 10, 64)
	if err != nil {
		return fmt.Errorf("collector: 非法 ts=%q", ts)
	}
	skew := v.now().Sub(time.Unix(secs, 0))
	if skew < 0 {
		skew = -skew
	}
	if skew > v.maxSkew() {
		return fmt.Errorf("collector: ts 超出允许偏差（%s）", v.maxSkew())
	}
	want := hex.EncodeToString(sign(secret, e.AppID, e.EventID, ts))
	got := strings.ToLower(sig)
	if !hmac.Equal([]byte(got), []byte(want)) {
		return ErrInvalidSignature
	}
	return nil
}

// sign 计算签名原文的 HMAC-SHA256。
func sign(secret, appID, eventID, ts string) []byte {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(appID + ":" + eventID + ":" + ts))
	return mac.Sum(nil)
}

// Sign 计算采集签名（供接入方与测试使用）。
func Sign(secret, appID, eventID, ts string) string {
	return hex.EncodeToString(sign(secret, appID, eventID, ts))
}
