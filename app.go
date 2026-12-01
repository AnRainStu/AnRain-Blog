package main

import (
	"embed"
	"encoding/json"
	"html/template"
	"io/fs"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

//go:embed templates/*.html assets/*
var assetsFS embed.FS

type navLink struct {
	Path    string
	Label   string
	Current bool
}

type bodyLine struct {
	ID      string
	Heading bool
	Text    string
}

type page struct {
	Prefix    string
	LangLabel string
	Pocket    []navLink
	Lang      string
	LangTag   string
	Path      string
	T         func(string) string
	Title     string
	Desc      string
	CSS       string
	Work      string
	Nav       []navLink
	Languages [][3]string
	Posts     []Post
	Post      Post
	Category  string
	Query     string
	Lines     []bodyLine
	Entries   []bodyLine
	SiteURL   string
	Canonical string
	JSONLD    template.JS
	Today     string
	CSRF      string
	Admin     *adminPage
}

type app struct {
	store  *Store
	auth   *auth
	static string
	css    string
	pages  map[string]map[string]*template.Template
}

func newApp(store *Store, a *auth, staticDir string) (*app, error) {
	tmpl := func(lang, name string) (*template.Template, error) {
		files := []string{"templates/layout.html", "templates/" + name + ".html"}
		return template.New("layout").Funcs(template.FuncMap{
			"postHref":  navHref,
			"digits":    func(v int) string { return itoa(v) },
			"hasMarker": strings.Contains,
			"ordinal": func(v int) string {
				n := itoa(v)
				if len(n) < 2 {
					n = "0" + n
				}
				return n
			},
			"t": translator(lang),
		}).ParseFS(assetsFS, files...)
	}
	pages := map[string]map[string]*template.Template{}
	for _, name := range []string{"admin_login", "admin_list", "admin_edit"} {
		pages[name] = map[string]*template.Template{}
		for _, lang := range []string{"en", "zh", "ja"} {
			parsed, err := tmpl(lang, name)
			if err != nil {
				return nil, err
			}
			pages[name][lang] = parsed
		}
	}
	return &app{store: store, auth: a, static: staticDir, css: findCSS(staticDir), pages: pages}, nil
}

func findCSS(dir string) string {
	entries, err := os.ReadDir(filepath.Join(dir, "_astro"))
	if err != nil {
		return ""
	}
	best := ""
	for _, entry := range entries {
		if filepath.Ext(entry.Name()) != ".css" {
			continue
		}
		info, err := entry.Info()
		if err != nil {
			continue
		}
		if best == "" || info.Size() > mustSize(dir, best) {
			best = entry.Name()
		}
	}
	if best == "" {
		return ""
	}
	return "/_astro/" + best
}

func mustSize(dir, name string) int64 {
	info, err := os.Stat(filepath.Join(dir, "_astro", name))
	if err != nil {
		return 0
	}
	return info.Size()
}

func (a *app) routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/releases", a.apiReleases)
	mux.HandleFunc("GET /api/releases/{id}", a.apiPost)
	mux.HandleFunc("GET /api/status", a.apiStatus)
	mux.HandleFunc("GET /assets/", a.embedded)
	mux.HandleFunc("GET /admin/login", a.loginForm)
	mux.HandleFunc("POST /admin/login", a.loginSubmit)
	mux.HandleFunc("POST /admin/logout", a.requireAdmin(a.logout))
	mux.HandleFunc("GET /admin", a.requireAdmin(a.adminList))
	mux.HandleFunc("POST /admin/status", a.requireAdmin(a.adminStatus))
	mux.HandleFunc("GET /admin/posts/new", a.requireAdmin(a.editForm))
	mux.HandleFunc("POST /admin/posts", a.requireAdmin(a.editSubmit))
	mux.HandleFunc("GET /admin/posts/{id}/edit", a.requireAdmin(a.editForm))
	mux.HandleFunc("POST /admin/posts/{id}", a.requireAdmin(a.editSubmit))
	mux.HandleFunc("POST /admin/posts/{id}/delete", a.requireAdmin(a.deletePost))
	mux.HandleFunc("/", a.staticFile)
	return mux
}

func (a *app) embedded(w http.ResponseWriter, r *http.Request) {
	sub, err := fs.Sub(assetsFS, "assets")
	if err != nil {
		http.NotFound(w, r)
		return
	}
	http.StripPrefix("/assets/", http.FileServer(http.FS(sub))).ServeHTTP(w, r)
}

func (a *app) staticFile(w http.ResponseWriter, r *http.Request) {
	if a.static == "" {
		http.NotFound(w, r)
		return
	}
	http.FileServer(http.Dir(a.static)).ServeHTTP(w, r)
}

func (a *app) basePage(r *http.Request) *page {
	return a.langPage(r, languageOf(r.URL.Path))
}

func (a *app) langPage(r *http.Request, lang string) *page {
	t := translator(lang)
	links := [][2]string{{"/", "工作台"}, {"/rom/", "ROM 档案"}, {"/lab/", "实验室"}, {"/projects/", "开源项目"}, {"/about/", "关于 PH2"}, {"/contact/", "联系与支持"}}
	nav := make([]navLink, 0, len(links))
	base, _ := stripLang(r.URL.Path)
	for _, link := range links {
		current := base == link[0] || (link[0] == "/rom/" && strings.HasPrefix(base, "/post/"))
		nav = append(nav, navLink{Path: localPath(link[0], lang), Label: t(link[1]), Current: current})
	}
	languages := [][3]string{{"zh", "中文", localPath(base, "zh")}, {"en", "English", localPath(base, "en")}, {"ja", "日本語", localPath(base, "ja")}}
	return &page{
		SiteURL: siteBase, Canonical: siteBase + r.URL.Path,
		Prefix: localPath("/", lang), LangLabel: strings.ToUpper(lang), Lang: lang, LangTag: localeTag(lang),
		Path: r.URL.Path, T: t, CSS: a.css, Work: t(a.store.WorkStatus()), Nav: nav, Pocket: nav[:3], Languages: languages,
		Today: time.Now().Format("2006-01-02"),
	}
}

func navHref(prefix string, id int64) string {
	if prefix == "/" {
		return "/post/" + itoa64(id) + "/"
	}
	return prefix + "post/" + itoa64(id) + "/"
}

func itoa64(v int64) string { return itoa(int(v)) }

func (a *app) render(w http.ResponseWriter, name string, data *page) {
	data.JSONLD = structuredData(data)
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	if err := a.pages[name][data.Lang].ExecuteTemplate(w, "layout", data); err != nil {
		log.Printf("render %s: %v", name, err)
	}
}






func itoa(v int) string {
	if v == 0 {
		return "0"
	}
	digits := []byte{}
	for v > 0 {
		digits = append([]byte{byte('0' + v%10)}, digits...)
		v /= 10
	}
	return string(digits)
}

func (a *app) apiReleases(w http.ResponseWriter, r *http.Request) {
	posts, err := a.store.Posts(r.URL.Query().Get("category"))
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	_ = json.NewEncoder(w).Encode(posts)
}

func (a *app) apiPost(w http.ResponseWriter, r *http.Request) {
	id, ok := parsePostID("/post/" + r.PathValue("id"))
	if !ok {
		http.NotFound(w, r)
		return
	}
	post, err := a.store.Post(id)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	_ = json.NewEncoder(w).Encode(post)
}

func (a *app) apiStatus(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	_ = json.NewEncoder(w).Encode(map[string]string{"work_status": a.store.WorkStatus()})
}

func siteURL() string {
	if value := os.Getenv("SITE_URL"); value != "" {
		return strings.TrimSuffix(value, "/")
	}
	return "https://phh2.top"
}

var siteBase = siteURL()

func structuredData(p *page) template.JS {
	website := map[string]any{
		"@type": "WebSite", "@id": siteBase + "/#website", "name": "AnRainStudio", "url": siteBase + "/",
		"inLanguage": p.LangTag, "description": p.T("PH2 的个人工作台，记录一加 13T ROM、开源小工具和旧硬件实验。"),
		"publisher": map[string]any{"@id": siteBase + "/#person"},
	}
	person := map[string]any{"@type": "Person", "@id": siteBase + "/#person", "name": "AnRain", "alternateName": "PH2", "url": "https://github.com/AnRainStu"}
	graph := []any{website, person}
	if p.Post.ID != 0 {
		graph = append(graph, map[string]any{
			"@type": "BlogPosting", "@id": siteBase + p.Path + "#post", "headline": p.T(p.Post.Title),
			"description": p.T(p.Post.Summary), "datePublished": p.Post.PublishedAt, "inLanguage": "zh-CN",
			"url": siteBase + p.Path, "author": map[string]any{"@id": siteBase + "/#person"},
			"image":            siteBase + "/social.png",
			"isPartOf":         map[string]any{"@id": siteBase + "/#website"},
			"mainEntityOfPage": map[string]any{"@type": "WebPage", "@id": siteBase + p.Path},
		})
	}
	raw, err := json.Marshal(map[string]any{"@context": "https://schema.org", "@graph": graph})
	if err != nil {
		return ""
	}
	return template.JS(raw)
}




func itoaF(v int) string {
	whole := itoa(v)
	if v >= 0 {
		return whole + ".5"
	}
	return whole
}
