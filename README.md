# Listening Archive — My Year in Albums

[打开画廊](https://mars0205.github.io/SelfBuildTools/tools/listening-archive/) · [独立源码](https://github.com/Mars0205/ListeningArchive) · [设计说明](DESIGN.md) · [数据与授权](SOURCES.md)

![暖白与朱红主题](screenshots/01.jpg)

这是一个静态年度十佳唱片展。2025 是**聆听年份**，不是专辑发行年份。示例排名、推荐与第一人称短评是演示文案，不代表站主的真实收听记录。没有播放器、音频下载或跟踪脚本。

## 直接在网页编辑（推荐）

打开画廊，点右上角 **Edit** → 选择排名 → **只输入专辑名** → 搜索 → 点选对应封面 → 保存并查看。无需输入歌手或图片地址。编辑器从 iTunes Search / Lookup 查询歌手、封面、链接、发行日、风格、曲目和时长，不确定时留空。可调整年份、排名、短评、推荐曲目和主题。排名改变后其余条目自动顺移。

- **切换来源**：搜索框上方选择 Apple Music、MusicBrainz（查不同发行版）或 Internet Archive（Netlabels 独立厂牌）。Apple 可手动切换十个地区；自动选区未找到同名结果时会补查另一区。切换来源或地区时沿用已填的专辑名并重新查询。搜索词只发往所选目录，网络封面另由对应图片服务提供。
- **保存并查看**：仅保存到当前浏览器，立即更新画廊、Index 和分享海报。榜单记录网络封面地址，不会把远程图片打包到配置文件。
- **网络封面导出**：Share 中选单张或年度海报，确认有权使用后勾选「使用网络封面」。勾选仅用于当前海报，切换类型要重新确认。个人非商业用途不自动取得授权；[iTunes Search API](https://performance-partners.apple.com/search-api) 对宣传素材有用途限制，仅在另有适用授权或合法依据时使用。若服务不可用或禁止跨域，面板会列出未加载的排名；在编辑器中点「使用自有封面」可以替换为有权使用的本地图片。
- **备份与发布 → 导出榜单**：下载 `albums.json`，其中 `coverData` 包含在网页上传的图片。原有静态封面仍引用项目资源。换设备或清除浏览数据前先备份，换设备后导入并保存。
- **公开更新**：站主在编辑器点「在 GitHub 上传」，把导出的文件保持原名上传至 SelfBuildTools 的 `listening-archive/content/`，提交到 `main`。Pages 部署成功后刷新，选择「恢复线上版」并保存，取消本机覆盖。此操作不会同步独立源码仓库，参见下方部署说明。不要上传私密内容。

![网页编辑器](screenshots/editor.jpg)

## 本地运行

推荐 Node.js 24、npm。独立仓库在根目录执行；在 SelfBuildTools 中先 `cd listening-archive`。

```sh
npm ci
npm run dev
# 构建和预览
npm run build
npm run preview
```

打开终端给出的本机地址，不要双击 HTML。Vite 构建相对路径，静态产物在 `dist/`。示例已缓存，安装依赖后可断网构建。`dev` 和 `build` 启动时都会先运行 `fetch:albums`。编辑榜单后另开终端执行 `npm run fetch:albums` 或重启开发服务器。

## 换成自己的榜单

修改 [content/albums.json](content/albums.json) 中的 `year` 和 `albums`；保留十项，`rank` 为不重复的 1–10。覆盖示例时请**删除原来的 `localId` 和 `theme`**，否则仍会使用示例本地快照或配色。单项最小示例：

```json
{
  "rank": 1,
  "title": "In Rainbows",
  "artist": "Radiohead",
  "review": "写下自己的短评。可以用换行符分段。",
  "picks": ["Reckoner"]
}
```

1. `review` 写个人评价，`picks` 可省略。它们始终来自配置，不会被网络刷新覆盖。
2. `npm run fetch:albums` 按名称与歌手查询 MusicBrainz。看终端候选；无法确认时填 `mbid`（发行版 UUID），必要时用 `country` 缩小范围。没有的数据留空。`npm run fetch:albums -- --refresh` 强制重查网络条目。
3. **封面许可单独确认**：有权使用对应发行封面时，添加 `"coverAllowed": true` 才从 Cover Art Archive 下载。也可放入 `public/artwork/`，配置 `"override": {"cover":"artwork/my-cover.jpg"}`。不提供时以编号占位。手动修订其他数据也放在 `override`，详见 [SOURCES.md](SOURCES.md)。缓存保存在 `public/metadata/`，有需要时与图片一并提交。不要将密钥、私密材料或不再有权分发的文件留在 `public/`。
4. Sharp 采样封面并生成明暗主题。可用 `"theme": {"bg":"#f6f2e9", "ink":"#191916", "number":"#f34823", "accent":"#c13415"}` 部分或全部覆盖背景、正文、排名和辅助色；使用六位十六进制色。正文对比度不足 4.5:1 时自动修正。`src/catalog.json`、`src/edition.json` 是生成文件，不手改。

## 浏览与分享

滚轮、方向键、拖动主封面或转盘、点缩略图均可切换；上下滑动阅读长评。Index 打开全部专辑，Esc 关闭弹窗。歌手旁箭头跳转到已知平台或发行来源。系统减少动态效果设置会关闭位移动画。

Share → Single album / Annual Top 10 → 选择 1080 × 1350、1080 × 1920 或 1920 × 1080 → Save PNG。Canvas 独立排版；超长内容会缩字，仍放不下时海报添加省略号，正文完整保留。中日韩文字使用设备字体。HTTPS 或 localhost 上，浏览器支持时显示 Copy image 和原生分享；不支持时使用下载。在线封面使用限定来源的匿名跨域请求。

[深色主题](screenshots/02.jpg) · [松绿主题](screenshots/03.jpg) · [手机](screenshots/mobile.jpg) · [总览](screenshots/index.jpg) · [分享面板](screenshots/share.jpg) · [单张海报](screenshots/poster-0.jpg) · [年度海报](screenshots/poster-1.jpg)

## 部署

- **SelfBuildTools**：从综合仓库根目录执行 `(cd listening-archive && npm ci && npm run build)` 和 `python3 build_site.py --base-path /SelfBuildTools/`。在仓库设置 Pages → GitHub Actions，推送 `main` 即由已有工作流发布，入口 `/SelfBuildTools/tools/listening-archive/`。本地也可运行 `python3 script_hub/server.py`。独立仓库是该目录的子树，两个远端不会自行同步；维护者可在综合仓库提交修改后执行 `git subtree push --prefix=listening-archive https://github.com/Mars0205/ListeningArchive.git main`。
- **独立 GitHub Pages**：构建后把 `dist/` 的内容放入独立仓库的 `gh-pages` 分支根目录，在 Settings → Pages 选择 Deploy from a branch → `gh-pages` / `(root)`。不要发布源码目录。
- **Cloudflare Pages**：根目录为独立仓库根或综合仓库的 `listening-archive`，设置 `NODE_VERSION=24`，命令 `npm ci && npm run build`，输出 `dist`。

## 测试和素材

```sh
npm test
npx playwright install chromium --only-shell
npm run test:browser
```

浏览器测试以随附示例为基准，会更新 `screenshots/`，在 `.cache/` 生成六张 PNG。覆盖真实 Chromium 鼠标、触控模拟、键盘、连续切换、回环、总览、缩减动效、长文与异常封面。手机实机原生分享仍取决于系统。

示例封面为 [blocSonic](https://archive.org/details/blocsonic) 在 Internet Archive 发布的完整 JPG，发布条目标注 [CC BY-NC-ND 3.0](https://creativecommons.org/licenses/by-nc-nd/3.0/)，限非商业用途，请完整保留原作、署名和许可。Fishes 插画：Aline Longatte。曲序、日期与时长来自条目文件元数据，风格为示例编辑归类。各项来源和授权链接也见 Index 页尾与对应 JSON。

[01 Garmisch](https://archive.org/details/BSOG0026) · [02 Just Plain Ant](https://archive.org/details/BSOG0016) · [03 Just Plain Ant](https://archive.org/details/BSOG0007) · [04 Cassette Tape Bandits](https://archive.org/details/BSOG0048) · [05 Liam Stewart](https://archive.org/details/BSOG0022) · [06 CM aka Creative](https://archive.org/details/BSOG0004) · [07 Tab](https://archive.org/details/BSOG0017) · [08 BADLUCK](https://archive.org/details/BSOG0028) · [09 ETHX](https://archive.org/details/BSOG0005) · [10 Just Plain Ant](https://archive.org/details/BSOG0023)

本地字体：[Inter Tight](public/inter-tight-license.txt)、[Anton](public/anton-license.txt)。
