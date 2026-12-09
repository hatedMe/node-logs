// Package ratelimit 提供进程内按 key 的令牌桶限流，用于采集与鉴权入口防刷。
// 单实例内存实现：多实例部署时各自独立限流（等效额度乘以实例数）。
package ratelimit

import (
	"net/http"
	"sync"
	"time"

	"github.com/hatedMe/node-logs/internal/httpx"
)

// bucket 是单个 key 的令牌桶。
type bucket struct {
	tokens float64
	last   time.Time
}

// Limiter 按 key 做令牌桶限流：容量为 burst，按 rate 每秒补充。
type Limiter struct {
	mu      sync.Mutex
	buckets map[string]*bucket
	rate    float64
	burst   float64
	now     func() time.Time
	lastGC  time.Time
	// gcEvery 是闲置桶清理周期。
	gcEvery time.Duration
}

// New 创建限流器；rate<=0 或 burst<=0 时视为不限流（Allow 恒为 true）。
func New(rate float64, burst int) *Limiter {
	if burst < 1 {
		burst = 1
	}
	return &Limiter{
		buckets: map[string]*bucket{},
		rate:    rate,
		burst:   float64(burst),
		now:     time.Now,
		gcEvery: time.Minute,
	}
}

// Enabled 返回是否启用限流。
func (l *Limiter) Enabled() bool { return l.rate > 0 }

// Allow 判断 key 是否允许一次请求，允许则消耗一个令牌。
func (l *Limiter) Allow(key string) bool {
	if !l.Enabled() {
		return true
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.now()
	l.gc(now)

	b := l.buckets[key]
	if b == nil {
		b = &bucket{tokens: l.burst, last: now}
		l.buckets[key] = b
	}
	if elapsed := now.Sub(b.last).Seconds(); elapsed > 0 {
		b.tokens += elapsed * l.rate
		if b.tokens > l.burst {
			b.tokens = l.burst
		}
		b.last = now
	}
	if b.tokens < 1 {
		return false
	}
	b.tokens--
	return true
}

// gc 清理长期闲置的桶，避免内存无界增长。
// 调用方必须持有锁。
func (l *Limiter) gc(now time.Time) {
	if now.Sub(l.lastGC) < l.gcEvery {
		return
	}
	l.lastGC = now
	idle := 2 * time.Duration(float64(time.Second)*l.burst/l.rate)
	if idle < time.Minute {
		idle = time.Minute
	}
	for key, b := range l.buckets {
		if now.Sub(b.last) > idle {
			delete(l.buckets, key)
		}
	}
}

// Middleware 按 keyFn 计算的 key 限流；超限时返回 429。
func (l *Limiter) Middleware(keyFn func(*http.Request) string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !l.Allow(keyFn(r)) {
			httpx.WriteError(w, http.StatusTooManyRequests, "请求过于频繁，请稍后重试")
			return
		}
		next.ServeHTTP(w, r)
	})
}
