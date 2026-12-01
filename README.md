# AnRainStudio · PH2 的工作台

个人主页与 ROM 发布站。Astro 负责静态页面，Go 读 SQLite 提供 ROM 档案、文章详情和后台，界面支持中英日三语、昼夜主题和移动端底部导航。

## 快速开始

```bash
npm ci
npm run build
cp .env.example .env      # 填入 ADMIN_PASSWORD 与 SITE_URL
go run .                  # 默认 http://127.0.0.1:8080
```

后台在 `/admin`，首次启动会自动建库并导入 `content/releases.json`。完整部署、备份与运维步骤见下方「部署」。

## 视觉与内容

以纸本维修手册为视觉基准。参考 [Letterform Archive 的编目方式](https://letterformarchive.org/online-archive/) 和 [图形规范手册的版面秩序](https://exhibitions.letterformarchive.org/10x10/artworks/nasa-graphic-standards-manual)。首页插画为本地绘制的 H61 工作机结构示意，不是精确电路布线图。图版交代设备、指引线解释器件，不使用通用太空插画。

原子组件负责字标、标签和入口；组合组件负责发布条目、引用、底包参考、支持弹窗和电费计算；整块工具和插画放在 `src/components/organisms`。全站样式从 `src/styles/app.css` 载入，布局使用 Tailwind CSS 4，语义颜色复用昼夜主题变量。保留原有基础样式，不加载 Preflight；图版、纸纹和转场保留专用 CSS。

对照 [线上站点](https://phh2.top/) 2026-11-22 的公开页面整理 `content/releases.json`：保留七篇发布的线上 ID、正文、链接和逐篇支持开关。工作状态为此次快照，不是实时状态。原站邮箱在可读页面中为占位符，不生成无效邮件链接。

工作台、实验室、项目、关于、联系各自生成独立 HTML，支持直达；ROM 档案与文章详情由 Go 实时渲染。Swup 只替换正文，导航、终端和主题按钮跨页保留。新增页面内交互时，在 `src/scripts/navigation.ts` 的页面进入和离开阶段初始化或清理；不要假设每次翻页都会重新执行模块脚本。GitHub Pages 备用站与静态快照导出不在本目录，仍由原仓库的脚本生成。

## 后端与后台

公开 ROM 档案、文章详情和 `/api/releases` 由 Go 直接读 SQLite，Astro 负责其余静态页面。`go run .` 启动服务，默认监听 `127.0.0.1:8080`，`-static dist` 指向 Astro 构建产物；`-data` 或 `ANRAIN_DATA_DIR` 指定数据目录，首次启动会建库并导入 `content/releases.json`，保留原有发布 ID。

后台在 `/admin`，密码从环境变量 `ADMIN_PASSWORD` 读取。把 `.env.example` 复制成 `.env`，填至少 12 位的 `ADMIN_PASSWORD`，启动时自动写入或更新 bcrypt 哈希；改完 `.env` 重启即可，不用再交互输入。`.env` 已在忽略列表里，不要提交。想临时交互设置可以删掉该变量后执行 `go run . -set-password`。

`.env` 支持 `ADMIN_PASSWORD`、`ANRAIN_DATA_DIR`、`ADDR`、`ANRAIN_STATIC`、`COOKIE_SECURE`、`SITE_URL`；命令行参数优先于文件，`-env 路径` 或 `ANRAIN_ENV_FILE` 可换配置文件。登录态是 HMAC 签名的 HttpOnly Cookie，所有写操作校验 CSRF，登录失败不锁定，请自行使用足够长的密码。旧 Flask 的 werkzeug 密码哈希无法在 Go 里校验，从旧库迁移后需要重设一次密码。部署时请用反向代理终止 TLS，并备份 `data/` 目录；数据库不会导出到静态站。

## 部署

下面按「一台 Linux 服务器 + 域名 + 反向代理」写，全程只监听本机，公网流量由反向代理终止 TLS。

### 1. 准备环境

- Go 1.27 与 Node.js 26（构建 Astro 用，运行时不需 Node）
- 服务器上需要一个只给服务账户读写的目录放数据

```bash
git clone <仓库> anrain && cd anrain
npm ci
go mod download
```

### 2. 配置环境变量

```bash
cp .env.example .env
chmod 600 .env
```

`.env` 是唯一的部署配置来源，`ADMIN_PASSWORD` 至少 12 位：

```ini
ADMIN_PASSWORD=一串足够长的密码
SITE_URL=https://你的域名
ANRAIN_DATA_DIR=/srv/anrain/data
ADDR=127.0.0.1:8080
ANRAIN_STATIC=dist
COOKIE_SECURE=1
```

- `SITE_URL` 决定 canonical、分享图、结构化数据里的绝对地址，上线前务必改成正式域名
- `COOKIE_SECURE=1` 只在 HTTPS 后面开启，否则本地 HTTP 调试无法保存登录态
- `ADDR` 保持 `127.0.0.1`，让反向代理转发；不要直接暴露端口

### 3. 构建

```bash
npm run build                                   # 生成 dist/，含 Tailwind 与全部静态页
go build -trimpath -ldflags "-s -w" -o anrain-server .
```

`dist/` 与 `anrain-server` 都要带到服务器；Go 进程直接读 `dist/`，不会在运行时构建前端。

顺序很重要：`.env` 要在 `npm run build` 之前就位。静态页面的 canonical、分享图地址在构建时烘焙进 HTML，Go 渲染的 ROM 与文章页则每次请求读取运行时环境；构建时缺 `SITE_URL` 会让静态页保留旧域名。也可以只给构建加一次环境变量：`SITE_URL=https://你的域名 npm run build`。

### 4. 数据目录与首次启动

```bash
sudo mkdir -p /srv/anrain/data
sudo chown -R anrain:anrain /srv/anrain
./anrain-server -env .env
```

首次启动会创建 `data/blog.sqlite3`、`data/secret.key`，并从 `content/releases.json` 导入初始发布（保留原有 ID）。`secret.key` 是会话签名密钥，跟数据库一起备份，丢失只会让所有登录态失效。

用 curl 确认三件事再挂反向代理：

```bash
curl -sI http://127.0.0.1:8080/rom/ | head -1      # 200
curl -s  http://127.0.0.1:8080/api/status          # {"work_status":"..."}
curl -sI http://127.0.0.1:8080/admin/login | head -1
```

### 5. systemd

`/etc/systemd/system/anrain.service`：

```ini
[Unit]
Description=AnRainStudio
After=network.target

[Service]
Type=simple
User=anrain
WorkingDirectory=/srv/anrain
ExecStart=/srv/anrain/anrain-server -env /srv/anrain/.env
Restart=on-failure
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=/srv/anrain/data

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now anrain
journalctl -u anrain -f
```

### 6. 反向代理

Caddy 会自动申请证书：

```caddyfile
你的域名 {
    encode zstd gzip
    reverse_proxy 127.0.0.1:8080
}
```

nginx 的等价配置，注意保留真实 Host 与 IP：

```nginx
server {
    listen 443 ssl;
    server_name 你的域名;
    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### 7. 更新

```bash
git pull
npm ci && npm run build
go build -trimpath -ldflags "-s -w" -o anrain-server .
sudo systemctl restart anrain
```

数据库结构变更会在启动时自动执行；先备份 `data/` 再更新，尤其是跨多个提交升级时。

### 8. 备份与恢复

```bash
# 备份：先合并 WAL，再整目录复制
sqlite3 data/blog.sqlite3 "PRAGMA wal_checkpoint(TRUNCATE);"
tar czf "anrain-data-$(date +%F).tar.gz" data/
```

恢复时停服务、解包覆盖 `data/`、再启动。`secret.key` 与 `blog.sqlite3` 必须一起恢复，否则会退化为要求重新登录。

### 9. 日常运维

- 改密码：编辑 `.env` 的 `ADMIN_PASSWORD` 后重启，启动日志会提示已更新
- 发布内容：登录 `/admin` 新建或编辑，公开页立即生效，无需重启
- 查看状态：`journalctl -u anrain -f`；接口 `/api/status` 可用于外部监控
- 登录没有失败锁定，密码强度就是唯一门槛；不要复用别处密码

### 10. 常见问题

- 启动报 `address already in use`：`ADDR` 的端口被占用（例如 qBittorrent 常占 8080），换端口或停掉占用者
- 打开页面 404 或没有样式：`ANRAIN_STATIC` 指向的 `dist/` 不存在或路径写错，重新 `npm run build`
- ROM 页空白：数据库被清空且没有初始数据，检查 `data/blog.sqlite3` 是否存在、是否有写权限
- 登录后立刻失效：HTTPS 环境下没开 `COOKIE_SECURE=1`，或反向代理改写了 Cookie 域名

## 站点索引与验证

正式地址由 `.env` 的 `SITE_URL` 决定（缺省 `https://phh2.top`），Go 服务的 canonical、分享图和结构化数据与 Astro 构建的 canonical、sitemap 链接都读这一个值，换域名或做测试环境只改环境变量。`src/site.ts` 的栏目描述用于页面元数据和构建生成的 `/llms.txt`；文章用各自摘要，索引只列公开发布页，不列外部下载链接。

本地运行 `npm ci`、`go vet ./...`、`go test ./...`、`npm run check`、`npm run build`，然后用 `npx playwright install chromium` 安装浏览器并运行 `npm test`。`npm run check:i18n` 会扫描源码里用到的翻译键，缺一条就让检查失败。已有 Chromium 时可用 `CHROMIUM_PATH` 指定可执行文件。CI 在 PR、主分支推送和手动触发时执行同样的检查，浏览器测试失败时上传报告、截图与追踪数据。
