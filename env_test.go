package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestLoadEnvFile(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, ".env")
	if err := os.WriteFile(path, []byte("# comment\nADMIN_PASSWORD=\"secret-value\"\nexport ADDR=127.0.0.1:9000\nbroken line\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("ADMIN_PASSWORD", "")
	t.Setenv("ADDR", "")
	if err := loadEnvFile(path); err != nil {
		t.Fatal(err)
	}
	if got := os.Getenv("ADMIN_PASSWORD"); got != "secret-value" {
		t.Fatalf("ADMIN_PASSWORD=%q", got)
	}
	if got := os.Getenv("ADDR"); got != "127.0.0.1:9000" {
		t.Fatalf("ADDR=%q", got)
	}
	if err := loadEnvFile(filepath.Join(dir, "missing")); err != nil {
		t.Fatalf("missing file should be ignored: %v", err)
	}
}

func TestEnvPasswordDoesNotOverrideShellValue(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, ".env")
	if err := os.WriteFile(path, []byte("ADMIN_PASSWORD=from-file\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("ADMIN_PASSWORD", "from-shell")
	if err := loadEnvFile(path); err != nil {
		t.Fatal(err)
	}
	if got := os.Getenv("ADMIN_PASSWORD"); got != "from-shell" {
		t.Fatalf("expected shell value to win, got %q", got)
	}
}

func TestSyncPasswordFromEnv(t *testing.T) {
	store := newTestStore(t)
	if _, err := syncPassword(store, "short"); err == nil {
		t.Fatal("short password should be rejected")
	}
	changed, err := syncPassword(store, "a-long-enough-password")
	if err != nil || !changed {
		t.Fatalf("first sync: changed=%v err=%v", changed, err)
	}
	if !checkPassword(store.PasswordHash(), "a-long-enough-password") {
		t.Fatal("stored hash does not verify")
	}
	changed, err = syncPassword(store, "a-long-enough-password")
	if err != nil || changed {
		t.Fatalf("repeat sync should be a no-op: changed=%v err=%v", changed, err)
	}
	changed, err = syncPassword(store, "another-long-password")
	if err != nil || !changed {
		t.Fatalf("changed password should update: changed=%v err=%v", changed, err)
	}
	if !checkPassword(store.PasswordHash(), "another-long-password") {
		t.Fatal("new password does not verify")
	}
}
