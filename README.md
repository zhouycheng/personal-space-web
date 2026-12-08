<p align="center"><strong>Rayce Zhou 的个人网站</strong></p>

<p align="center">
  <img src="docs/visuals/homepage.webp" alt="奶油色背景上的蓝色手绘肖像和首页介绍" width="100%">
</p>

<p align="center">
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-26.9.0-339933" alt="Node.js 26.9.0"></a>
  <a href="https://astro.build/"><img src="https://img.shields.io/badge/Astro-7-BC52EE" alt="Astro 7"></a>
  <br>
  <a href="#页面">页面</a> ·
  <a href="#本地开发">本地开发</a> ·
  <a href="#前台应用监听">前台应用监听</a> ·
  <a href="docs/develop/deployment.md">部署手册</a> ·
  <a href="CHANGELOG.md">变更记录</a>
</p>

手绘线条随滚动串起自我介绍、跳舞、项目、相册和联系方式。网站按访客当地时间自动切换配色，07:00 至 19:00 使用浅色，其余时间使用深色。右下角可手动切换，偏好保留到下一个日夜分界。使用 `?theme=light` 可直接打开浅色预览。

## 页面

- `/` 展示跳舞、三个精选项目和相册。照片可以拖动，打开后用方向键或滑动切换。页尾的气泡会显示当前上报的前台应用。
- `/projects/` 列出完整项目清单，按 GitHub 仓库创建时间排序，日期按北京时间显示。资料在 [projects.ts](src/reference/projects.ts)。
- 在 [projects.ts](src/reference/projects.ts) 中将 `featuredProject` 改为项目的 `name`，首页和完整项目页会同步用手绘双圈标出它。选中前三项以外的项目时，它会占用首页第三个位置。
- `/journal/` 按发布日期展示日记和写作热力图。窄屏可横向滑动查看全年，从文章返回时会保留热力图的位置。`/journal/<slug>/` 是单篇地址。原稿放在 [src/content/journal](src/content/journal)，文件名决定文章地址，日期写在 `pubDate`，草稿标为 `draft: true`。

页面入口在 [src/pages](src/pages)，共享排版和首页交互在 [src/reference](src/reference)。相册文件按内容的 SHA-256 命名，换图时更新文件名和 [照片清单](src/reference/photos.ts)。设计与素材署名见 [素材说明](public/reference-notice.txt)。

## 本地开发

使用 [.node-version](.node-version) 指定的 Node.js。

```sh
npm ci
npm run dev
```

开发服务默认监听 `127.0.0.1:4321`。生产构建写入 `dist/`，用 Node 预览服务同时提供静态页面和前台状态接口。

```sh
npm run build
npm run preview
```

## 前台应用监听

在登录的 macOS 图形会话中运行以下命令。以下示例将 [window-monitor](window-monitor) 连到同一台 Mac 的站点服务。

```sh
cargo install --path window-monitor --locked
window-monitor config server http://127.0.0.1:4321
openssl rand -hex 32 | window-monitor config token --stdin
window-monitor start
window-monitor status
```

`pause` 暂停监听，`autostart on` 设置登录时自动启动。`config` 显示当前设置，`alias set "Google Chrome" "Chrome"` 设置应用别名，`logs --follow` 查看上报日志。修改配置后重启监听器即可加载新设置。

监听器在应用切换时检测前台应用，默认每秒最多上报一次，空闲时每 20 秒发送一次心跳。已配置别名的应用使用短名，其余使用 macOS 显示名。首页的气泡可见时订阅同源 `GET /api/presence` 的 SSE 流，60 秒收不到有效上报后清空应用状态。

远端使用 HTTPS，并通过 `WINDOW_MONITOR_TOKEN` 提供与客户端一致的写入凭据。转发规则和发布步骤见 [部署手册](docs/develop/deployment.md)。

## 验证

```sh
npm run check
node --test tests/*.test.mjs
npm run build
npx playwright install chromium webkit
npm run test:e2e
cargo test --locked --manifest-path window-monitor/Cargo.toml
```

Playwright 检查桌面及手机视口的首页、项目、相册和日记。默认复用 4321 端口的站点服务，端口空闲时启动生产构建预览。
