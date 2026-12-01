package main

import (
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"regexp"
	"strings"
	"testing"
)

type testSite struct {
	server *httptest.Server
	client *http.Client
	store  *Store
}

func newTestSite(t *testing.T) *testSite {
	t.Helper()
	store := newTestStore(t)
	_ = store.SetSetting("password", mustHash(t, "correct-horse-battery"))
	site, err := newApp(store, &auth{key: []byte(strings.Repeat("k", 32))}, "")
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(site.routes())
	t.Cleanup(server.Close)
	jar, _ := cookiejar.New(nil)
	client := &http.Client{Jar: jar, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	return &testSite{server: server, client: client, store: store}
}

func mustHash(t *testing.T, password string) string {
	t.Helper()
	hash, err := hashPassword(password)
	if err != nil {
		t.Fatal(err)
	}
	return hash
}

func (s *testSite) get(t *testing.T, path string) (int, string) {
	t.Helper()
	response, err := s.client.Get(s.server.URL + path)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	var body strings.Builder
	buf := make([]byte, 4096)
	for {
		n, err := response.Body.Read(buf)
		body.Write(buf[:n])
		if err != nil {
			break
		}
	}
	return response.StatusCode, body.String()
}

var csrfPattern = regexp.MustCompile(`name="csrf_token" value="([^"]+)"`)

func (s *testSite) login(t *testing.T, password string) int {
	t.Helper()
	_, page := s.get(t, "/admin/login")
	match := csrfPattern.FindStringSubmatch(page)
	if match == nil {
		t.Fatal("login page has no csrf token")
	}
	form := url.Values{"csrf_token": {match[1]}, "password": {password}}
	response, err := s.client.PostForm(s.server.URL+"/admin/login", form)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	return response.StatusCode
}

func TestArchiveServesPostsFromDatabase(t *testing.T) {
	site := newTestSite(t)
	posts, err := site.store.Posts("")
	if err != nil || len(posts) != 7 {
		t.Fatalf("store has %d posts", len(posts))
	}
	status, body := site.get(t, "/api/releases")
	if status != http.StatusOK || !strings.Contains(body, "HyperOS") {
		t.Fatalf("api releases: status %d", status)
	}
	status, body = site.get(t, "/api/releases/2")
	if status != http.StatusOK || !strings.Contains(body, "Flyme") || !strings.Contains(body, "Body") {
		t.Fatalf("api post: status %d", status)
	}
}

func TestPublishingAppearsImmediately(t *testing.T) {
	site := newTestSite(t)
	if code := site.login(t, "correct-horse-battery"); code != http.StatusSeeOther {
		t.Fatalf("login status %d", code)
	}
	_, page := site.get(t, "/admin/posts/new")
	match := csrfPattern.FindStringSubmatch(page)
	if match == nil {
		t.Fatal("editor has no csrf token")
	}
	form := url.Values{
		"csrf_token": {match[1]}, "title": {"Live build"}, "category": {"移植 ROM"},
		"version": {"v9"}, "summary": {"published live"}, "body": {"【已知问题】none"},
		"download_url": {"https://example.com/rom"}, "published_at": {"2026-12-01"},
	}
	response, err := site.client.PostForm(site.server.URL+"/admin/posts", form)
	if err != nil {
		t.Fatal(err)
	}
	response.Body.Close()
	if response.StatusCode != http.StatusSeeOther {
		t.Fatalf("create status %d", response.StatusCode)
	}
	status, body := site.get(t, "/api/releases")
	if status != http.StatusOK || !strings.Contains(body, "Live build") {
		t.Fatal("new release did not appear in the releases api")
	}
	posts, err := site.store.Posts("")
	if err != nil || len(posts) != 8 {
		t.Fatalf("store has %d posts", len(posts))
	}
}

func TestAdminRequiresSessionAndCSRF(t *testing.T) {
	site := newTestSite(t)
	response, err := site.client.Get(site.server.URL + "/admin")
	if err != nil {
		t.Fatal(err)
	}
	response.Body.Close()
	if response.StatusCode != http.StatusSeeOther || response.Header.Get("Location") != "/admin/login" {
		t.Fatalf("anonymous /admin should redirect to login, got %d %s", response.StatusCode, response.Header.Get("Location"))
	}
	if code := site.login(t, "wrong-password"); code != http.StatusUnauthorized {
		t.Fatalf("wrong password status %d", code)
	}
	if code := site.login(t, "correct-horse-battery"); code != http.StatusSeeOther {
		t.Fatalf("login status %d", code)
	}
	response, err = site.client.PostForm(site.server.URL+"/admin/status", url.Values{"work_status": {"posting"}})
	if err != nil {
		t.Fatal(err)
	}
	response.Body.Close()
	if response.StatusCode != http.StatusBadRequest {
		t.Fatalf("post without csrf should fail, got %d", response.StatusCode)
	}
	_, page := site.get(t, "/admin")
	match := csrfPattern.FindStringSubmatch(page)
	form := url.Values{"csrf_token": {match[1]}, "work_status": {"posting"}}
	response, err = site.client.PostForm(site.server.URL+"/admin/status", form)
	if err != nil {
		t.Fatal(err)
	}
	response.Body.Close()
	if response.StatusCode != http.StatusSeeOther {
		t.Fatalf("status update failed with %d", response.StatusCode)
	}
	if got := site.store.WorkStatus(); got != "posting" {
		t.Fatalf("work status not saved: %q", got)
	}
}

func TestAPIReflectsDatabase(t *testing.T) {
	site := newTestSite(t)
	response, err := site.client.Get(site.server.URL + "/api/releases")
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK || !strings.HasPrefix(response.Header.Get("Content-Type"), "application/json") {
		t.Fatalf("unexpected API response %d %s", response.StatusCode, response.Header.Get("Content-Type"))
	}
}

func TestAdminLanguageSwitchesWithout404(t *testing.T) {
	site := newTestSite(t)
	status, body := site.get(t, "/admin/login?lang=zh")
	if status != http.StatusOK || !strings.Contains(body, "管理员登录") {
		t.Fatalf("zh admin login: status %d", status)
	}
	if !strings.Contains(body, `href="/admin/login?lang=ja"`) {
		t.Fatal("admin language links should stay on the admin path")
	}
	status, body = site.get(t, "/admin/login")
	if status != http.StatusOK || !strings.Contains(body, "管理员登录") {
		t.Fatalf("language should persist through the cookie: status %d", status)
	}
}

func TestSiteURLComesFromEnvironment(t *testing.T) {
	t.Setenv("SITE_URL", "https://example.test/")
	siteBase = siteURL()
	t.Cleanup(func() { siteBase = siteURL() })
	site := newTestSite(t)
	status, body := site.get(t, "/admin/login")
	if status != http.StatusOK {
		t.Fatalf("status %d", status)
	}
	if !strings.Contains(body, `content="https://example.test/social.png"`) || !strings.Contains(body, `href="https://example.test/admin/login"`) {
		t.Fatal("page did not use SITE_URL for assets or canonical link")
	}
	if strings.Contains(body, "phh2.top") {
		t.Fatal("hardcoded site url leaked into the page")
	}
}
