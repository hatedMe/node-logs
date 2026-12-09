// Package collector 实现采集协议：旧埋点参数归一化、校验与发布。
package collector

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/hatedMe/node-logs/internal/store"
)

// maxFutureSkew 允许事件时间超前服务端的上限，超出视为非法事件时间。
const maxFutureSkew = 24 * time.Hour

// maxUABytes UA 上限（截断而非拒绝，避免正常长 UA 被丢弃）。
const maxUABytes = 1024

// knownParams 是归一化消费的参数名；其余参数原样进入 Extra。
// 注意：ty / scl / random 等遗留参数有意不在此列，以便进入 Extra 存档。
var knownParams = map[string]bool{
	"dm": true, "pvid": true, "uvmark": true, "url": true, "arg": true,
	"v": true, "scr": true, "lg": true, "tz": true, "d": true,
	"ref_host": true, "event_id": true, "session_id": true, "fmt": true,
}

// EventNormalizer 将旧埋点参数转换为统一事件，并补充服务端字段。
type EventNormalizer struct {
	IPSalt            string
	TrustProxyHeaders bool
	// MaxEventAge 是允许的事件时间最早距今时长（防伪造历史时间污染统计）；
	// <=0 表示不限制。回放久远历史数据时可临时调大。
	MaxEventAge time.Duration
	// Now 返回服务端当前时间；测试可注入固定时钟。
	Now func() time.Time
}

func (n *EventNormalizer) now() time.Time {
	if n.Now != nil {
		return n.Now()
	}
	return time.Now()
}

// Normalize 解析 GET 查询参数、表单与 POST JSON，返回统一事件。
func (n *EventNormalizer) Normalize(r *http.Request) (store.RawEvent, error) {
	now := n.now()
	params, err := requestParams(r)
	if err != nil {
		return store.RawEvent{}, err
	}

	appID := strings.TrimSpace(params.Get("pvid"))
	if appID == "" {
		return store.RawEvent{}, fmt.Errorf("缺少必填参数 pvid")
	}

	eventTime := now
	if raw := strings.TrimSpace(params.Get("d")); raw != "" {
		ms, err := strconv.ParseInt(raw, 10, 64)
		if err != nil || ms <= 0 {
			return store.RawEvent{}, fmt.Errorf("非法事件时间 d=%q", raw)
		}
		eventTime = time.UnixMilli(ms).UTC()
		if eventTime.After(now.Add(maxFutureSkew)) {
			return store.RawEvent{}, fmt.Errorf("事件时间超出允许范围 d=%q", raw)
		}
		if maxAge := n.MaxEventAge; maxAge > 0 && eventTime.Before(now.Add(-maxAge)) {
			return store.RawEvent{}, fmt.Errorf("事件时间超出允许范围 d=%q", raw)
		}
	}

	eventID := strings.TrimSpace(params.Get("event_id"))
	if eventID == "" {
		eventID, err = generateID()
		if err != nil {
			return store.RawEvent{}, fmt.Errorf("生成 event_id 失败: %w", err)
		}
	}

	visitorID := strings.TrimSpace(params.Get("uvmark"))
	if visitorID == "" || strings.EqualFold(visitorID, "null") || strings.EqualFold(visitorID, "undefined") {
		visitorID, err = generateID()
		if err != nil {
			return store.RawEvent{}, fmt.Errorf("生成 visitor_id 失败: %w", err)
		}
	}

	kind, host := trafficSource(params)
	return store.RawEvent{
		SourceKind: kind, SourceHost: host,
		EventID:    eventID,
		AppID:      appID,
		VisitorID:  visitorID,
		SessionID:  strings.TrimSpace(params.Get("session_id")),
		URL:        params.Get("url"),
		Arg:        params.Get("arg"),
		Version:    params.Get("v"),
		Screen:     params.Get("scr"),
		Lang:       params.Get("lg"),
		TZ:         params.Get("tz"),
		Domain:     params.Get("dm"),
		EventTime:  eventTime,
		ReceivedAt: now,
		UA:         truncateRunes(r.Header.Get("User-Agent"), maxUABytes),
		IPHash:     HashIP(ClientIP(r, n.TrustProxyHeaders), n.IPSalt),
		Extra:      extraParams(params),
	}, nil
}

var sourceLabel = regexp.MustCompile(`^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$`)

func validSourceHost(host string) bool {
	if len(host) > 253 {
		return false
	}
	for _, label := range strings.Split(host, ".") {
		if !sourceLabel.MatchString(label) {
			return false
		}
	}
	return true
}

func trafficSource(params url.Values) (string, string) {
	if !params.Has("ref_host") {
		return "", ""
	}
	raw := params.Get("ref_host")
	if raw == "" {
		return "direct", ""
	}
	host := strings.TrimSuffix(strings.ToLower(raw), ".")
	if !validSourceHost(host) {
		return "", ""
	}
	current := params.Get("dm")
	if h, _, err := net.SplitHostPort(current); err == nil {
		current = h
	}
	current = strings.TrimSuffix(strings.ToLower(current), ".")
	if current == "click" || !validSourceHost(current) {
		return "", ""
	}
	if host == current {
		return "internal", ""
	}
	return "external", host
}

// requestParams 合并 URL 查询、表单与 JSON 请求体；JSON 优先级最高。
func requestParams(r *http.Request) (url.Values, error) {
	// ParseForm 合并 URL 查询与 urlencoded 表单；JSON 体不受影响。
	if err := r.ParseForm(); err != nil {
		return nil, fmt.Errorf("解析请求参数失败: %w", err)
	}
	params := r.Form
	if !isJSON(r) {
		return params, nil
	}
	decoder := json.NewDecoder(r.Body)
	decoder.UseNumber()
	var body map[string]any
	if err := decoder.Decode(&body); err != nil {
		return nil, fmt.Errorf("解析 JSON 请求体失败: %w", err)
	}
	for k, v := range body {
		if k == "ref_host" {
			if _, ok := v.(string); !ok {
				params.Del(k)
				continue
			}
		}
		params.Set(k, jsonScalar(v))
	}
	return params, nil
}

func isJSON(r *http.Request) bool {
	return strings.Contains(strings.ToLower(r.Header.Get("Content-Type")), "json")
}

func jsonScalar(v any) string {
	switch v := v.(type) {
	case nil:
		return ""
	case string:
		return v
	case json.Number:
		return v.String()
	case float64:
		return strconv.FormatInt(int64(v), 10)
	case bool:
		return strconv.FormatBool(v)
	default:
		// 嵌套对象/数组用 JSON 表示，避免 fmt.Sprint 产出 map[...] 脏字符串。
		if raw, err := json.Marshal(v); err == nil {
			return string(raw)
		}
		return fmt.Sprint(v)
	}
}

// extraParams 收集归一化未消费的参数，上限 32 项、每项 256 字符。
// sig/ts 参与签名校验，优先进入 Extra，不被其他参数挤出；
// 其余键按字典序截断，保证同请求多次归一化结果一致。
func extraParams(params url.Values) map[string]string {
	extra := map[string]string{}
	for _, k := range []string{"sig", "ts"} {
		if vs := params[k]; len(vs) > 0 {
			extra[k] = truncateRunes(vs[0], 256)
		}
	}
	keys := make([]string, 0, len(params))
	for k := range params {
		if knownParams[k] || k == "sig" || k == "ts" {
			continue
		}
		keys = append(keys, k)
	}
	sort.Strings(keys)
	for _, k := range keys {
		if len(extra) >= 32 {
			break
		}
		if vs := params[k]; len(vs) > 0 {
			extra[k] = truncateRunes(vs[0], 256)
		}
	}
	return extra
}

func generateID() (string, error) {
	var b [16]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "", err
	}
	return hex.EncodeToString(b[:]), nil
}

func truncateRunes(s string, max int) string {
	if len(s) <= max {
		return s
	}
	runes := []rune(s)
	if len(runes) <= max {
		return s
	}
	return string(runes[:max])
}

// ClientIP 按配置解析客户端 IP。默认只信任连接地址，忽略全部代理头；
// 仅当 trustProxy 为 true 时按 X-Forwarded-For（最左）→ X-Real-IP → 连接地址回退。
func ClientIP(r *http.Request, trustProxy bool) string {
	if trustProxy {
		if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
			if first := strings.TrimSpace(strings.Split(xff, ",")[0]); first != "" {
				return first
			}
		}
		if xri := strings.TrimSpace(r.Header.Get("X-Real-IP")); xri != "" {
			return xri
		}
	}
	if host, _, err := net.SplitHostPort(r.RemoteAddr); err == nil {
		return host
	}
	return r.RemoteAddr
}

// HashIP 用 HMAC-SHA256（盐为 key）对 IP 求哈希，返回 64 位十六进制。
// 明文 IP 只用于求哈希，不进入事件持久化字段。
// 哈希前先归一化：IPv6 简写/全写与 IPv4 映射地址必须得到同一哈希，
// 否则同一地址的不同写法会被计成多个独立 IP。
func HashIP(ip, salt string) string {
	if parsed := net.ParseIP(strings.TrimSpace(ip)); parsed != nil {
		ip = parsed.String()
	}
	mac := hmac.New(sha256.New, []byte(salt))
	mac.Write([]byte(ip))
	return hex.EncodeToString(mac.Sum(nil))
}
