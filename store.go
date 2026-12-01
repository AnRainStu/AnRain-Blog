package main

import (
	"crypto/rand"
	"database/sql"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

//go:embed content/releases.json
var contentFS embed.FS

var ErrNotFound = errors.New("not found")

type Post struct {
	ID           int64
	Title        string
	Category     string
	Version      string
	Summary      string
	Body         string
	DownloadURL  string
	ExtraURL     string
	ExtraLabel   string
	PublishedAt  string
	ShowDonation bool
	UpdatedAt    string
}

type Store struct{ db *sql.DB }

func OpenStore(dir string) (*Store, error) {
	if err := os.MkdirAll(dir, 0o750); err != nil {
		return nil, err
	}
	dsn := "file:" + filepath.Join(dir, "blog.sqlite3") + "?_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)"
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(4)
	s := &Store{db: db}
	return s, s.migrate()
}

func (s *Store) Close() error { return s.db.Close() }

func (s *Store) migrate() error {
	_, err := s.db.Exec(`
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, category TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT '', summary TEXT NOT NULL, body TEXT NOT NULL,
  download_url TEXT NOT NULL DEFAULT '', extra_url TEXT NOT NULL DEFAULT '',
  published_at TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  show_donation INTEGER NOT NULL DEFAULT 0, extra_label TEXT NOT NULL DEFAULT ''
);`)
	if err != nil {
		return err
	}
	var count int
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM posts`).Scan(&count); err != nil || count > 0 {
		return err
	}
	return s.seed()
}

func (s *Store) seed() error {
	raw, err := contentFS.ReadFile("content/releases.json")
	if err != nil {
		return err
	}
	var seeds []struct {
		ID          int64  `json:"id"`
		Title       string `json:"title"`
		Category    string `json:"category"`
		Version     string `json:"version"`
		Summary     string `json:"summary"`
		Body        string `json:"body"`
		DownloadURL string `json:"download_url"`
		ExtraURL    string `json:"extra_url"`
		ExtraLabel  string `json:"extra_label"`
		PublishedAt string `json:"published_at"`
		Support     bool   `json:"support"`
	}
	if err := json.Unmarshal(raw, &seeds); err != nil {
		return err
	}
	now := time.Now().Format("2006-01-02 15:04:05")
	_, err = s.db.Exec(`INSERT OR IGNORE INTO settings (key,value) VALUES ('work_status','正在上学')`)
	if err != nil {
		return err
	}
	for _, p := range seeds {
		_, err := s.db.Exec(`INSERT INTO posts (id,title,category,version,summary,body,download_url,extra_url,extra_label,published_at,created_at,updated_at,show_donation) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
			p.ID, p.Title, p.Category, p.Version, p.Summary, p.Body, p.DownloadURL, p.ExtraURL, p.ExtraLabel, p.PublishedAt, now, now, p.Support)
		if err != nil {
			return err
		}
	}
	return nil
}

const postColumns = `id,title,category,version,summary,body,download_url,extra_url,extra_label,published_at,show_donation,updated_at`

func scanPost(row interface{ Scan(...any) error }) (Post, error) {
	var p Post
	err := row.Scan(&p.ID, &p.Title, &p.Category, &p.Version, &p.Summary, &p.Body, &p.DownloadURL, &p.ExtraURL, &p.ExtraLabel, &p.PublishedAt, &p.ShowDonation, &p.UpdatedAt)
	return p, err
}

var categoryGroups = [][2]any{
	{"native", []string{"Android 16", "Android 17", "类原生"}},
	{"official", []string{"官改 ROM", "官改"}},
	{"port", []string{"移植 ROM", "应用移植", "移植"}},
}

func (s *Store) Posts(category string) ([]Post, error) {
	query, args := `SELECT `+postColumns+` FROM posts`, []any{}
	if category != "" {
		for _, group := range categoryGroups {
			if group[0] == category {
				list := group[1].([]string)
				query += ` WHERE category IN (` + strings.TrimSuffix(strings.Repeat("?,", len(list)), ",") + `)`
				for _, c := range list {
					args = append(args, c)
				}
			}
		}
	}
	rows, err := s.db.Query(query+` ORDER BY published_at DESC, id DESC`, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	posts := []Post{}
	for rows.Next() {
		p, err := scanPost(rows)
		if err != nil {
			return nil, err
		}
		posts = append(posts, p)
	}
	return posts, rows.Err()
}

func (s *Store) Post(id int64) (Post, error) {
	p, err := scanPost(s.db.QueryRow(`SELECT `+postColumns+` FROM posts WHERE id=?`, id))
	if errors.Is(err, sql.ErrNoRows) {
		return Post{}, ErrNotFound
	}
	return p, err
}

func (s *Store) SavePost(p *Post) error {
	if err := validatePost(p); err != nil {
		return err
	}
	now := time.Now().Format("2006-01-02 15:04:05")
	if p.ID == 0 {
		result, err := s.db.Exec(`INSERT INTO posts (title,category,version,summary,body,download_url,extra_url,extra_label,published_at,created_at,updated_at,show_donation) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
			p.Title, p.Category, p.Version, p.Summary, p.Body, p.DownloadURL, p.ExtraURL, p.ExtraLabel, p.PublishedAt, now, now, p.ShowDonation)
		if err != nil {
			return err
		}
		p.ID, err = result.LastInsertId()
		return err
	}
	_, err := s.db.Exec(`UPDATE posts SET title=?,category=?,version=?,summary=?,body=?,download_url=?,extra_url=?,extra_label=?,published_at=?,updated_at=?,show_donation=? WHERE id=?`,
		p.Title, p.Category, p.Version, p.Summary, p.Body, p.DownloadURL, p.ExtraURL, p.ExtraLabel, p.PublishedAt, now, p.ShowDonation, p.ID)
	return err
}

func (s *Store) DeletePost(id int64) error {
	_, err := s.db.Exec(`DELETE FROM posts WHERE id=?`, id)
	return err
}

func (s *Store) setting(key string) string {
	var value string
	if err := s.db.QueryRow(`SELECT value FROM settings WHERE key=?`, key).Scan(&value); err != nil {
		return ""
	}
	return value
}

func (s *Store) SetSetting(key, value string) error {
	_, err := s.db.Exec(`INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`, key, value)
	return err
}

func (s *Store) WorkStatus() string   { return s.setting("work_status") }
func (s *Store) PasswordHash() string { return s.setting("password") }

var allowedCategories = []string{"Android 16", "Android 17", "类原生", "官改 ROM", "官改", "移植 ROM", "应用移植", "移植"}

func CategoryGroup(category string) string {
	for _, group := range categoryGroups {
		for _, c := range group[1].([]string) {
			if c == category {
				return group[0].(string)
			}
		}
	}
	return ""
}

func ReadSecret(dir string) ([]byte, error) {
	path := filepath.Join(dir, "secret.key")
	if raw, err := os.ReadFile(path); err == nil && len(strings.TrimSpace(string(raw))) >= 32 {
		return []byte(strings.TrimSpace(string(raw))), nil
	}
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return nil, err
	}
	key := []byte(hex.EncodeToString(buf))
	return key, os.WriteFile(path, key, 0o600)
}

func validatePost(p *Post) error {
	if strings.TrimSpace(p.Title) == "" || strings.TrimSpace(p.Summary) == "" || strings.TrimSpace(p.Body) == "" || strings.TrimSpace(p.PublishedAt) == "" {
		return errors.New("请填写标题、分类、摘要、正文和发布日期")
	}
	if !contains(allowedCategories, p.Category) {
		return errors.New("请选择有效的文章分类")
	}
	if len(p.Title) > 200 || len(p.Summary) > 500 || len(p.Body) > 30000 || len(p.Version) > 100 || len(p.DownloadURL) > 2000 || len(p.ExtraURL) > 2000 || len(p.ExtraLabel) > 60 {
		return errors.New("字段内容过长，请缩短后重试")
	}
	if _, err := time.Parse("2006-01-02", p.PublishedAt); err != nil {
		return errors.New("发布日期格式应为 YYYY-MM-DD")
	}
	for _, link := range []string{p.DownloadURL, p.ExtraURL} {
		if link != "" && !strings.HasPrefix(link, "https://") && !strings.HasPrefix(link, "http://") {
			return errors.New("链接必须是完整的 http 或 https 地址")
		}
	}
	return nil
}

func contains(list []string, value string) bool {
	for _, item := range list {
		if item == value {
			return true
		}
	}
	return false
}
