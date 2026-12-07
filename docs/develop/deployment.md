# 部署手册

容器用 Node 提供 Astro 的静态产物和 `/api/presence` 实时状态。Compose 把 4321 端口绑定到服务器回环地址，公开站点通过 HTTPS 反向代理访问。

## 本地容器

```sh
docker compose up --build -d
curl -fsS http://127.0.0.1:4321/api/health
```

使用 [.env.example](../../.env.example) 中的变量名配置 `WINDOW_MONITOR_TOKEN`。值只保存在服务器的运行环境，以及 macOS 监听器的本机配置中。容器可通过 `/api/health` 查询服务状态，首页、项目和日记分别用 `/`、`/projects/` 和 `/journal/` 验证。

## HTTPS 与 SSE

在 HTTPS 站点中将流量转发到同一个 Node 服务。下面的 Nginx 配置适用于网站对应的 `server` 块。

```nginx
location / {
    proxy_pass http://127.0.0.1:4321;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
}

location = /api/presence {
    proxy_pass http://127.0.0.1:4321;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 75s;
}
```

`GET /api/presence` 会发送当前应用状态，然后以 20 秒间隔发送保活消息。带相同 Bearer 凭据的 `PUT /api/presence` 接收 `{"app":"Chrome"}` 或 `{"app":null}`，成功时返回 `204`。状态随进程保存，部署时使用单个服务实例，并让 Nginx 将读写请求送到同一个实例。

## GitHub Actions

PR 和推送到 `main` 时，[工作流](../../.github/workflows/deploy.yml)安装锁定依赖，执行类型检查、Node 测试和静态构建。只有 `main` 的推送事件，且 Actions variable `JUSTINSPACE_AUTO_DEPLOY` 为 `true` 时，才会继续发布镜像并部署。

发布作业复用同一轮 CI 的 `dist/`，通过 BuildKit 的 `verified-site` 构建上下文写入镜像。运行镜像安装静态服务所需的 npm 依赖。镜像推送到 GHCR 后以 digest 交给部署作业。部署作业通过 Tailscale SSH 调用 `deployctl`，等待容器通过健康检查，并检查公开站点的首页、项目页和日记页。

首次配置服务器时，需要 Docker Engine、Compose、Nginx、TLS 和 Tailscale。把 [Compose 文件](../../docker-compose.yml)放到 `/srv/justinspace/docker-compose.yml`，将 [deployctl](../../scripts/deploy/deployctl.sh)安装为 `/usr/local/sbin/deployctl`。按 [目标配置](../../scripts/deploy/targets/justinspace.conf.example) 注册 `justinspace`，用 [sudoers 示例](../../scripts/deploy/deployctl.sudoers)授权部署账号。目标配置和脚本由 root 管理，凭据通过环境和标准输入传入。

给 Actions 的 `production` 环境配置 `TAILSCALE_SERVER`、`PRODUCTION_URL`、`TS_OAUTH_CLIENT_ID` 和 `TS_AUDIENCE`。外部 URL 使用 HTTPS，Tailscale 策略允许 `tag:ci` 通过 SSH 调用部署账号。发布和拉取镜像使用作业级 `GITHUB_TOKEN`。

## 检查与回滚

```sh
docker compose ps
docker compose logs --tail=100 justinspace
curl -fsS http://127.0.0.1:4321/api/health
curl -NsS http://127.0.0.1:4321/api/presence
```

最后一个命令保持 SSE 连接，观察初始状态后可按 Ctrl+C 退出。遇到无法更新的气泡，可用 `window-monitor status` 和 `window-monitor logs --follow` 检查连接、服务地址和写入响应。

新容器健康检查失败时，`deployctl` 尝试恢复上一镜像。公开页面的检查失败时，工作流会请求回滚并复查恢复后的健康接口和首页。服务器侧可用 `deployctl rollback justinspace` 执行同一回滚，按脚本要求从标准输入传入有权拉取镜像的短期凭据。
