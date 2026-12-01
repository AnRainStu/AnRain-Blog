package main

import (
	"net/http"
	"strconv"
	"strings"
)

type adminPage struct {
	Title      string
	Error      string
	Notice     string
	Posts      []Post
	Post       Post
	New        bool
	Categories []string
	CSRF       string
	Work       string
}

func (a *app) adminBase(w http.ResponseWriter, r *http.Request) *page {
	lang := adminLanguage(r)
	if requested := r.URL.Query().Get("lang"); validLanguage(requested) {
		lang = requested
		http.SetCookie(w, &http.Cookie{Name: "admin_lang", Value: lang, Path: "/admin", SameSite: http.SameSiteLaxMode, MaxAge: 1 << 20})
	}
	page := a.langPage(r, lang)
	for i := range page.Languages {
		page.Languages[i][2] = r.URL.Path + "?lang=" + page.Languages[i][0]
	}
	page.Admin = &adminPage{Categories: allowedCategories, Work: page.Work}
	return page
}

func adminLanguage(r *http.Request) string {
	if cookie, err := r.Cookie("admin_lang"); err == nil && validLanguage(cookie.Value) {
		return cookie.Value
	}
	return "zh"
}

func validLanguage(lang string) bool {
	return lang == "en" || lang == "zh" || lang == "ja"
}

func (a *app) requireAdmin(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !a.isAdmin(r) {
			http.Redirect(w, r, "/admin/login", http.StatusSeeOther)
			return
		}
		if r.Method == http.MethodPost {
			csrf, _ := a.auth.session(r)
			if csrf == "" || csrf != r.PostFormValue("csrf_token") {
				http.Error(w, errBadCSRF.Error(), http.StatusBadRequest)
				return
			}
		}
		next(w, r)
	}
}

func (a *app) isAdmin(r *http.Request) bool {
	_, admin := a.auth.session(r)
	return admin
}

func (a *app) csrfFor(w http.ResponseWriter, r *http.Request) string {
	if csrf, _ := a.auth.session(r); csrf != "" {
		return csrf
	}
	token, err := newCSRF()
	if err != nil {
		return ""
	}
	a.auth.setSession(w, token, false)
	return token
}

func (a *app) loginForm(w http.ResponseWriter, r *http.Request) {
	if a.isAdmin(r) {
		http.Redirect(w, r, "/admin", http.StatusSeeOther)
		return
	}
	page := a.adminBase(w, r)
	page.Title = page.T("管理员登录")
	page.Admin.CSRF = a.csrfFor(w, r)
	if a.store.PasswordHash() == "" {
		page.Admin.Error = page.T("尚未设置管理员密码，请运行 go run . -set-password。")
	}
	a.render(w, "admin_login", page)
}

func (a *app) loginSubmit(w http.ResponseWriter, r *http.Request) {
	page := a.adminBase(w, r)
	page.Title = page.T("管理员登录")
	page.Admin.CSRF = a.csrfFor(w, r)
	if csrf, _ := a.auth.session(r); csrf == "" || csrf != r.PostFormValue("csrf_token") {
		http.Error(w, errBadCSRF.Error(), http.StatusBadRequest)
		return
	}
	if !checkPassword(a.store.PasswordHash(), r.PostFormValue("password")) {
		page.Admin.Error = page.T("密码不正确，或尚未设置管理员密码。")
		w.WriteHeader(http.StatusUnauthorized)
		a.render(w, "admin_login", page)
		return
	}
	token, err := newCSRF()
	if err != nil {
		http.Error(w, "会话创建失败", http.StatusInternalServerError)
		return
	}
	a.auth.setSession(w, token, true)
	http.Redirect(w, r, "/admin", http.StatusSeeOther)
}

func (a *app) logout(w http.ResponseWriter, r *http.Request) {
	a.auth.clearSession(w)
	http.Redirect(w, r, "/", http.StatusSeeOther)
}

func (a *app) adminList(w http.ResponseWriter, r *http.Request) {
	posts, err := a.store.Posts("")
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	page := a.adminBase(w, r)
	page.Title = page.T("发布管理")
	page.Admin.Posts = posts
	page.Admin.CSRF, _ = a.auth.session(r)
	page.Admin.Notice = r.URL.Query().Get("notice")
	a.render(w, "admin_list", page)
}

func (a *app) adminStatus(w http.ResponseWriter, r *http.Request) {
	status := strings.TrimSpace(r.PostFormValue("work_status"))
	if len([]rune(status)) > 120 {
		redirectWithNotice(w, r, "/admin", "工作状态不能超过 120 个字符。")
		return
	}
	if err := a.store.SetSetting("work_status", status); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	redirectWithNotice(w, r, "/admin", "工作状态已更新。")
}

func redirectWithNotice(w http.ResponseWriter, r *http.Request, target, notice string) {
	http.Redirect(w, r, target+"?notice="+strings.ReplaceAll(notice, " ", "+"), http.StatusSeeOther)
}

func (a *app) editForm(w http.ResponseWriter, r *http.Request) {
	page := a.adminBase(w, r)
	page.Admin.CSRF, _ = a.auth.session(r)
	if id, err := strconv.ParseInt(r.PathValue("id"), 10, 64); err == nil && id > 0 {
		post, err := a.store.Post(id)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		page.Admin.Post = post
		page.Admin.Title = page.T("编辑文章")
	} else {
		page.Admin.Post = Post{Category: "类原生", PublishedAt: page.Today}
		page.Admin.New = true
		page.Admin.Title = page.T("新建文章")
	}
	a.render(w, "admin_edit", page)
}

func (a *app) editSubmit(w http.ResponseWriter, r *http.Request) {
	page := a.adminBase(w, r)
	page.Admin.CSRF, _ = a.auth.session(r)
	post := Post{
		Title:        strings.TrimSpace(r.PostFormValue("title")),
		Category:     r.PostFormValue("category"),
		Version:      strings.TrimSpace(r.PostFormValue("version")),
		Summary:      strings.TrimSpace(r.PostFormValue("summary")),
		Body:         strings.ReplaceAll(r.PostFormValue("body"), "\r\n", "\n"),
		DownloadURL:  strings.TrimSpace(r.PostFormValue("download_url")),
		ExtraURL:     strings.TrimSpace(r.PostFormValue("extra_url")),
		ExtraLabel:   strings.TrimSpace(r.PostFormValue("extra_label")),
		PublishedAt:  strings.TrimSpace(r.PostFormValue("published_at")),
		ShowDonation: r.PostFormValue("show_donation") == "1",
	}
	id, _ := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if id > 0 {
		existing, err := a.store.Post(id)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		post.ID = existing.ID
	}
	if err := a.store.SavePost(&post); err != nil {
		page.Admin.Post = post
		page.Admin.New = id == 0
		page.Admin.Title = page.T("编辑文章")
		page.Admin.Error = err.Error()
		w.WriteHeader(http.StatusUnprocessableEntity)
		a.render(w, "admin_edit", page)
		return
	}
	redirectWithNotice(w, r, "/admin", "文章已保存。")
}

func (a *app) deletePost(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	if err := a.store.DeletePost(id); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	redirectWithNotice(w, r, "/admin", "文章已删除。")
}
