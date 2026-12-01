package main

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"
)

const sessionTTL = 12 * time.Hour

type auth struct {
	key    []byte
	secure bool
}

func (a *auth) sign(value string) string {
	mac := hmac.New(sha256.New, a.key)
	mac.Write([]byte(value))
	return base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

func (a *auth) issue(csrf string, admin bool) string {
	flag := "0"
	if admin {
		flag = "1"
	}
	payload := strconv.FormatInt(time.Now().Add(sessionTTL).Unix(), 10) + "|" + csrf + "|" + flag
	return base64.RawURLEncoding.EncodeToString([]byte(payload)) + "." + a.sign(payload)
}

func (a *auth) parse(cookie *http.Cookie) (csrf string, admin bool) {
	if cookie == nil {
		return "", false
	}
	encoded, signature, ok := strings.Cut(cookie.Value, ".")
	if !ok {
		return "", false
	}
	raw, err := base64.RawURLEncoding.DecodeString(encoded)
	if err != nil || subtle.ConstantTimeCompare([]byte(a.sign(string(raw))), []byte(signature)) != 1 {
		return "", false
	}
	parts := strings.Split(string(raw), "|")
	if len(parts) != 3 {
		return "", false
	}
	unix, err := strconv.ParseInt(parts[0], 10, 64)
	if err != nil || time.Now().Unix() > unix {
		return "", false
	}
	return parts[1], parts[2] == "1"
}

func (a *auth) session(r *http.Request) (csrf string, admin bool) {
	cookie, err := r.Cookie("anrain_session")
	if err != nil {
		return "", false
	}
	return a.parse(cookie)
}

func (a *auth) setSession(w http.ResponseWriter, csrf string, admin bool) {
	http.SetCookie(w, &http.Cookie{Name: "anrain_session", Value: a.issue(csrf, admin), Path: "/", HttpOnly: true, SameSite: http.SameSiteLaxMode, Secure: a.secure, MaxAge: int(sessionTTL.Seconds())})
}

func (a *auth) clearSession(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{Name: "anrain_session", Value: "", Path: "/", HttpOnly: true, SameSite: http.SameSiteLaxMode, Secure: a.secure, MaxAge: -1})
}

func newCSRF() (string, error) {
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(raw), nil
}

func hashPassword(password string) (string, error) {
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	return string(hash), err
}

func checkPassword(hash, password string) bool {
	if !strings.HasPrefix(hash, "$2") {
		return false
	}
	return bcrypt.CompareHashAndPassword([]byte(hash), []byte(password)) == nil
}

var errBadCSRF = errors.New("表单已过期，请刷新页面后重试")
