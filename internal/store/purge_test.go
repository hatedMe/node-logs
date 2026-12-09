package store

import (
	"context"
	"testing"
	"time"
)

func TestPurgeRawEvents(t *testing.T) {
	pool := testPool(t)
	s := &Store{pool: pool}
	ctx := context.Background()
	ensureApp(t, s, "800800")

	old := RawEvent{
		EventID: "evt-purge-old", AppID: "800800", VisitorID: "u1",
		URL: "/old", EventTime: time.Now().AddDate(0, 0, -40).UTC(),
		ReceivedAt: time.Now().UTC(), IPHash: "h1",
	}
	fresh := RawEvent{
		EventID: "evt-purge-new", AppID: "800800", VisitorID: "u1",
		URL: "/new", EventTime: time.Now().UTC(),
		ReceivedAt: time.Now().UTC(), IPHash: "h1",
	}
	if err := s.InsertRawEvents(ctx, []RawEvent{old, fresh}); err != nil {
		t.Fatalf("准备数据失败: %v", err)
	}

	deleted, err := s.PurgeRawEvents(ctx, 30)
	if err != nil {
		t.Fatalf("PurgeRawEvents 失败: %v", err)
	}
	if deleted != 1 {
		t.Fatalf("应删除 1 条过期事件，实际删除 %d 条", deleted)
	}
	var remaining int
	if err := pool.QueryRow(ctx, `SELECT COUNT(*) FROM raw_events`).Scan(&remaining); err != nil {
		t.Fatalf("统计剩余事件失败: %v", err)
	}
	if remaining != 1 {
		t.Fatalf("应剩余 1 条事件，实际 %d 条", remaining)
	}
}

func TestPurgeRawEventsNegativeDays(t *testing.T) {
	s := &Store{pool: nil}
	if _, err := s.PurgeRawEvents(context.Background(), -1); err == nil {
		t.Fatal("负保留天数应返回错误，实际为 nil")
	}
}

func TestPurgeAggregate(t *testing.T) {
	pool := testPool(t)
	s := &Store{pool: pool}
	ctx := context.Background()
	ensureApp(t, s, "800800")

	old := time.Now().UTC().AddDate(0, 0, -40)
	fresh := time.Now().UTC()
	for _, sess := range []Session{
		{SessionID: "sess-old", AppID: "800800", VisitorID: "u1", StartedAt: old, EndedAt: old, EventCount: 1},
		{SessionID: "sess-new", AppID: "800800", VisitorID: "u1", StartedAt: fresh, EndedAt: fresh, EventCount: 1},
	} {
		if err := s.InsertSession(ctx, sess); err != nil {
			t.Fatalf("准备会话失败: %v", err)
		}
	}
	for _, day := range []time.Time{old, fresh} {
		if _, err := s.InsertVisitorIfNew(ctx, VisitorKey{AppID: "800800", Date: day, VisitorID: "u1"}); err != nil {
			t.Fatalf("准备 UV 去重行失败: %v", err)
		}
		if _, err := s.InsertIPIfNew(ctx, IPKey{AppID: "800800", Date: day, IPHash: "h1"}); err != nil {
			t.Fatalf("准备 IP 去重行失败: %v", err)
		}
	}

	deleted, err := s.PurgeAggregate(ctx, 30)
	if err != nil {
		t.Fatalf("PurgeAggregate 失败: %v", err)
	}
	if deleted != 3 {
		t.Fatalf("应删除 3 行（1 会话 + 1 UV + 1 IP），实际删除 %d 行", deleted)
	}
	for table, want := range map[string]int{"sessions": 1, "daily_visitors": 1, "daily_ips": 1} {
		var count int
		if err := pool.QueryRow(ctx, `SELECT COUNT(*) FROM `+table).Scan(&count); err != nil {
			t.Fatalf("统计 %s 失败: %v", table, err)
		}
		if count != want {
			t.Errorf("%s 应剩 %d 行，实际 %d 行", table, want, count)
		}
	}
}

func TestPurgeAggregateNegativeDays(t *testing.T) {
	s := &Store{pool: nil}
	if _, err := s.PurgeAggregate(context.Background(), -1); err == nil {
		t.Fatal("负保留天数应返回错误，实际为 nil")
	}
}
