package main

import (
	"testing"
)

func newTestStore(t *testing.T) *Store {
	t.Helper()
	store, err := OpenStore(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = store.Close() })
	return store
}

func TestSeedKeepsPublishedIDs(t *testing.T) {
	store := newTestStore(t)
	post, err := store.Post(2)
	if err != nil {
		t.Fatal(err)
	}
	if post.Category != "移植 ROM" || post.PublishedAt != "2026-11-12" {
		t.Fatalf("unexpected seed post: %+v", post)
	}
	posts, err := store.Posts("")
	if err != nil {
		t.Fatal(err)
	}
	if len(posts) != 7 {
		t.Fatalf("expected 7 seeded posts, got %d", len(posts))
	}
	for i := 1; i < len(posts); i++ {
		if posts[i-1].PublishedAt < posts[i].PublishedAt {
			t.Fatalf("posts are not sorted newest first: %+v", posts)
		}
	}
}

func TestCategoryFilterUsesGroups(t *testing.T) {
	store := newTestStore(t)
	native, err := store.Posts("native")
	if err != nil {
		t.Fatal(err)
	}
	for _, post := range native {
		if CategoryGroup(post.Category) != "native" {
			t.Fatalf("%q leaked into native group", post.Category)
		}
	}
	if len(native) != 2 {
		t.Fatalf("expected 2 native posts, got %d", len(native))
	}
	unknown, err := store.Posts("unknown")
	if err != nil {
		t.Fatal(err)
	}
	if len(unknown) != 7 {
		t.Fatalf("unknown category should not filter, got %d", len(unknown))
	}
}

func TestSavePostValidatesAndUpdates(t *testing.T) {
	store := newTestStore(t)
	post := Post{Title: "New build", Category: "类原生", Version: "v1", Summary: "summary", Body: "body", PublishedAt: "2026-11-22"}
	if err := store.SavePost(&post); err != nil {
		t.Fatal(err)
	}
	if post.ID == 0 {
		t.Fatal("expected a new id")
	}
	post.Summary = "updated"
	if err := store.SavePost(&post); err != nil {
		t.Fatal(err)
	}
	stored, err := store.Post(post.ID)
	if err != nil {
		t.Fatal(err)
	}
	if stored.Summary != "updated" {
		t.Fatalf("update was not stored: %+v", stored)
	}
	if err := store.DeletePost(post.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := store.Post(post.ID); err != ErrNotFound {
		t.Fatalf("expected ErrNotFound after delete, got %v", err)
	}
}

func TestSavePostRejectsBadInput(t *testing.T) {
	store := newTestStore(t)
	cases := map[string]Post{
		"missing title":     {Category: "类原生", Summary: "s", Body: "b", PublishedAt: "2026-11-22"},
		"unknown category":  {Title: "t", Category: "custom", Summary: "s", Body: "b", PublishedAt: "2026-11-22"},
		"bad date":          {Title: "t", Category: "类原生", Summary: "s", Body: "b", PublishedAt: "22/11/2026"},
		"relative download": {Title: "t", Category: "类原生", Summary: "s", Body: "b", PublishedAt: "2026-11-22", DownloadURL: "/files/rom.zip"},
	}
	for name, post := range cases {
		if err := store.SavePost(&post); err == nil {
			t.Fatalf("%s: expected validation error", name)
		}
	}
}

func TestWorkStatusRoundTrip(t *testing.T) {
	store := newTestStore(t)
	if err := store.SetSetting("work_status", "正在适配新版本"); err != nil {
		t.Fatal(err)
	}
	if got := store.WorkStatus(); got != "正在适配新版本" {
		t.Fatalf("unexpected status %q", got)
	}
}
