# HentaiPark 第三方站点（自建）

给 [Hentai-Park](https://github.com/twobirdsfly/Hentai-Park) 用的外部站点仓库，格式对齐 [enenZs/HentaiPark-Sources](https://github.com/enenZs/HentaiPark-Sources)：一个 `index.json` + 每个站点一个 `.js`，应用里「我的 → 站点 → 添加站点」填仓库地址即可浏览、安装、更新。

当前 5 个站点，全部通过实站校验（列表 / 翻页 / 搜索 / 详情 / 可播放资源）。

## 导入地址

把下面任意一条填进应用「添加站点」（键 `index.json` 必须能直接取到）：

| 方式 | 地址 |
| --- | --- |
| GitHub Raw | `https://raw.githubusercontent.com/<你的账号>/<仓库名>/main/index.json` |
| jsDelivr（国内更稳） | `https://cdn.jsdelivr.net/gh/<你的账号>/<仓库名>@main/index.json` |
| ghproxy 反代 | `https://ghproxy.net/https://raw.githubusercontent.com/<你的账号>/<仓库名>/main/index.json` |

> 仓库还没推上去，推完把 `<你的账号>/<仓库名>` 换成实际值即可；三个地址取的是同一份文件。

## 站点清单

| key | 名称 | 类型 | 分类 | 列表 | 翻页 | 搜索 | 详情 | 播放 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `xnxx` | XNXX | video | adult | 月度最佳 / 最多观看 | ✓ | ✓ | ✓ | 直链 mp4 + HLS 双源 |
| `porntrex` | Porntrex | video | adult | 最新 / 热门 / 最高评分 | ✓ | ✓ | ✓ | KVS `get_file` mp4 多档 |
| `eighteen_av` | 18AV | video | jav | 9 个分区（中文字幕 / 有码 / 无码 / 素人 / 破坏马赛克 / H动画 / 国产自拍 / 写真 / 同人） | ✓ | ✓ | ✓ | 应用内网页（`webVideo`） |
| `kemono` | Kemono | comic | other | 最新（50 条/页，游标翻页） | ✓ | ✓ | ✓ | 图集逐张 |
| `coomer` | Coomer | comic | other | 最新（50 条/页，游标翻页） | ✓ | ✓ | ✓ | 图集逐张 |

实测规模（2026-12）：xnxx 36 卡/页、porntrex 85 卡/页、18AV 24–48 条/页、Kemono/Coomer `true_count` 千万级。

## 各站实现要点

- **XNXX**：列表 `/best/{YYYY-MM}/{page}`；搜索页卡片结构与列表页不同（`div[id="video_…"]`、无 `alt`、封面在 `thumbs-gcore.xnxx-cdn.com`），插件统一从 `a[href="/video-{code}/{slug}"]` 取编号，标题缺失时用 slug 还原。详情必须是 `/video-{code}/{slug}`，只给编号会 404。播放取 `setVideoUrlHigh/Low/setVideoHLS`。
- **Porntrex**：KVS 模板。详情页没有 `<h1>`，标题只存在于 `og:title`，且被写成 Unicode 小型大写字母（`ʙʟᴜᴇ`），插件用 `plain()` 还原；`og:image` 是协议相对地址，需补 `https:`。URL **不能带末尾斜杠**，带斜杠会拿到通用落地页。播放解析 `var flashvars` 里的 `video_url / video_alt_url / video_alt_url2`。
- **18AV**：站内搜索是 `GET /zh/fc_search/all/{关键字}/{page}.html`；分区列表 `/zh/{section}/all/{page}.html`。详情页不含 m3u8/mp4，播放地址由 `/js/content_mv_protect.js`（Packer + CryptoJS）动态生成，因此插件声明 `webVideo` 而非伪造 `videos`。
- **Kemono / Coomer**：走公开 API `GET /api/v1/posts?limit=50&o={offset}` 与 `GET /api/v1/{service}/user/{user}/post/{id}`，需 `Accept: text/css` 绕过 Cloudflare 的前端校验。附件条目自带 `server` 字段（`n1`–`n4` 分片），全图 `server + /data + path`、缩略图 `server + /thumbnail/data + path`，插件会从详情学习该主站域名并缓存。只有视频、没有任何图片的帖子在列表里会被跳过（拿不到可用封面）。

## 本地校验

```bash
npm ci --prefix <Hentai-Park>/tools/source-runner   # 首次
node tools/make-index.mjs        # 重算 index.json（manifest + sha256）
node tools/verify.mjs            # 只做静态一致性检查
node tools/verify.mjs --live     # 再加真实请求：列表 → 详情 → 播放/图集
```

`--live` 会真发请求，失败会逐条列出原因并以退出码 1 结束。仓库里不带任何抓包、日志和凭据。

改插件的规矩：`version` 三段数字，改脚本（含 i18n）必须同时升版本并重跑 `make-index.mjs`；`apiVersion` 固定 2；`minAppVersion` 不高于你实测过的 App 版本。

## 目录

```
index.json            仓库索引（应用读取的唯一入口）
xnxx.js               每个站点一个脚本，文件名与 index 的 file 字段一致
porntrex.js
eighteen_av.js
kemono.js
coomer.js
tools/make-index.mjs  生成索引（临时把脚本拷进 App 的 assets/sources 用官方 host 校验）
tools/verify.mjs      一致性 + 实站校验
```
## 发布注意（重要）

jsDelivr 对 `@main` 分支最长缓存 12 小时。**每次 push 后必须执行** `bash tools/purge-cdn.sh`，否则 App 端仍会取到旧的 `index.json`（实测曾出现 CDN 返回 13 条、本地已 276 条的情况）。
