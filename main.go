package main

import (
	"bufio"
	"errors"
	"flag"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"golang.org/x/term"
)

func main() {
	addr := flag.String("addr", "127.0.0.1:8080", "监听地址")
	dataDir := flag.String("data", "data", "数据目录")
	staticDir := flag.String("static", "dist", "Astro 构建产物目录")
	envFile := flag.String("env", ".env", "环境变量文件")
	setPassword := flag.Bool("set-password", false, "只同步管理员密码后退出")
	flag.Parse()

	if err := loadEnvFile(envOr("ANRAIN_ENV_FILE", *envFile)); err != nil {
		log.Fatal(err)
	}
	given := map[string]bool{}
	flag.Visit(func(f *flag.Flag) { given[f.Name] = true })
	if !given["addr"] {
		*addr = envOr("ADDR", *addr)
	}
	if !given["data"] {
		*dataDir = envOr("ANRAIN_DATA_DIR", *dataDir)
	}
	if !given["static"] {
		*staticDir = envOr("ANRAIN_STATIC", *staticDir)
	}

	store, err := OpenStore(*dataDir)
	if err != nil {
		log.Fatal(err)
	}
	defer store.Close()

	if os.Getenv("ADMIN_PASSWORD") != "" {
		changed, err := syncPassword(store, os.Getenv("ADMIN_PASSWORD"))
		if err != nil {
			log.Fatal(err)
		}
		if changed {
			log.Print("管理员密码已按 ADMIN_PASSWORD 更新")
		}
	}
	if *setPassword {
		if os.Getenv("ADMIN_PASSWORD") == "" {
			if err := promptPassword(store); err != nil {
				log.Fatal(err)
			}
		}
		return
	}

	key, err := ReadSecret(*dataDir)
	if err != nil {
		log.Fatal(err)
	}
	site, err := newApp(store, &auth{key: key, secure: os.Getenv("COOKIE_SECURE") == "1"}, *staticDir)
	if err != nil {
		log.Fatal(err)
	}
	log.Printf("AnRainStudio on http://%s · data=%s · static=%s", *addr, filepath.Clean(*dataDir), filepath.Clean(*staticDir))
	server := &http.Server{Addr: *addr, Handler: site.routes(), ReadHeaderTimeout: 10 * time.Second}
	log.Fatal(server.ListenAndServe())
}

func loadEnvFile(path string) error {
	file, err := os.Open(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	defer file.Close()
	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		key, value, ok := strings.Cut(strings.TrimPrefix(line, "export "), "=")
		if !ok {
			continue
		}
		key = strings.TrimSpace(key)
		value = strings.Trim(strings.TrimSpace(value), `"'`)
		if key == "" || os.Getenv(key) != "" {
			continue
		}
		if err := os.Setenv(key, value); err != nil {
			return err
		}
	}
	return scanner.Err()
}

func syncPassword(store *Store, password string) (bool, error) {
	if len([]rune(password)) < 12 {
		return false, errors.New("ADMIN_PASSWORD 至少需要 12 个字符")
	}
	if checkPassword(store.PasswordHash(), password) {
		return false, nil
	}
	hash, err := hashPassword(password)
	if err != nil {
		return false, err
	}
	return true, store.SetSetting("password", hash)
}

func envOr(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}

func promptPassword(store *Store) error {
	os.Stderr.WriteString("管理员密码（至少 12 个字符）: ")
	var password string
	if term.IsTerminal(int(os.Stdin.Fd())) {
		raw, err := term.ReadPassword(int(os.Stdin.Fd()))
		os.Stderr.WriteString("\n")
		if err != nil {
			return err
		}
		password = string(raw)
	} else {
		line, err := bufio.NewReader(os.Stdin).ReadString('\n')
		if err != nil && line == "" {
			return err
		}
		password = strings.TrimSpace(line)
	}
	if len([]rune(password)) < 12 {
		return errors.New("密码至少需要 12 个字符")
	}
	hash, err := hashPassword(password)
	if err != nil {
		return err
	}
	if err := store.SetSetting("password", hash); err != nil {
		return err
	}
	os.Stderr.WriteString("管理员密码已设置。\n")
	return nil
}
