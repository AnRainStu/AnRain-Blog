package main

import (
	"embed"
	"encoding/json"
	"strconv"
	"strings"
)

//go:embed src/messages.json
var messagesFS embed.FS

var messages = map[string][]string{}

func init() {
	raw, err := messagesFS.ReadFile("src/messages.json")
	if err == nil {
		_ = json.Unmarshal(raw, &messages)
	}
}

func translator(lang string) func(string) string {
	return func(key string) string {
		entry := messages[key]
		switch lang {
		case "zh":
			return key
		case "ja":
			if len(entry) > 1 {
				return entry[1]
			}
		default:
			if len(entry) > 0 {
				return entry[0]
			}
		}
		return key
	}
}

func languageOf(urlPath string) string {
	trimmed := strings.TrimPrefix(urlPath, "/")
	switch {
	case strings.HasPrefix(trimmed, "en/"):
		return "en"
	case strings.HasPrefix(trimmed, "ja/"):
		return "ja"
	}
	return "zh"
}

func localeTag(lang string) string {
	switch lang {
	case "zh":
		return "zh-CN"
	case "ja":
		return "ja"
	}
	return "en"
}

func localPath(p, lang string) string {
	if !strings.HasPrefix(p, "/") || strings.HasPrefix(p, "//") {
		return p
	}
	clean := strings.TrimPrefix(p, "/en")
	clean = strings.TrimPrefix(clean, "/ja")
	if clean == "" {
		clean = "/"
	}
	if lang == "zh" {
		return clean
	}
	if clean == "/" {
		return "/" + lang + "/"
	}
	return "/" + lang + clean
}

func stripLang(p string) (string, string) {
	trimmed := strings.TrimPrefix(p, "/")
	if strings.HasPrefix(trimmed, "en/") || strings.HasPrefix(trimmed, "ja/") {
		return "/" + trimmed[3:], trimmed[:2]
	}
	return "/" + trimmed, "zh"
}

func parsePostID(p string) (int64, bool) {
	trimmed := strings.Trim(strings.TrimPrefix(p, "/"), "/")
	if !strings.HasPrefix(trimmed, "post/") {
		return 0, false
	}
	id, err := strconv.ParseInt(strings.TrimPrefix(trimmed, "post/"), 10, 64)
	return id, err == nil && id > 0
}
