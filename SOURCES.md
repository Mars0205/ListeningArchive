# 元数据与封面

构建脚本使用 Node.js 24。运行 `node scripts/fetch.mjs` 会按排名合并 `content/albums.json` 和缓存，生成 `src/catalog.json`，不会改写你的短评或主题。需要同时更新主题时使用项目的 `npm run fetch:albums`。示例的 `localId` 指向 `public/metadata/<localId>.json`，不联网，刷新也不会覆盖它。**替换示例时删除 localId**。

普通条目示意（作为 `albums` 的其中一项，整个榜单必须有 1–10 各一项）：

```json
{
  "rank": 1,
  "title": "In Rainbows",
  "artist": "Radiohead",
  "review": "在雨里走了很久才想起来换歌。",
  "picks": ["Reckoner"],
  "country": "XW",
  "mbid": "1a33443c-3fff-450f-8298-efbc65659d32",
  "override": { "cover": "artwork/my-authorized-image.webp" }
}
```

- 从 `country` 起均为可选字段。没有 `mbid` 时按照 [MusicBrainz Release Search](https://musicbrainz.org/doc/MusicBrainz_API/Search) 查询最多 100 条候选。使用 Unicode NFKC 和小写匹配，不强行音译。可以输入出版时的原文或用 `mbid` 对应本地译名。`country` 限制发行地区，如 JP、US 或全球 XW。只接受高分且标题、署名匹配的正式发行。同一发行组优先最早日期，同日优先全球、数字版；不同发行组、同日不同曲数或只有疑似特殊版时不自动选，终端列出候选。需精确指定豪华版、重制版、区域版时请填 **release** 页面 URL 最后的 UUID，不是 release-group ID；它优先于名称和地区。
- 成功后保存 `public/metadata/mb-<hash>.json`，键包含标题、歌手、地区与发行版 ID。缓存不包含个人评价。`MB_REFRESH=1 npm run fetch:albums` 或 `node scripts/fetch.mjs --refresh` 强制更新。网络错误和临时限流最多重试两次，失败保留有效缓存；无结果仅显示配置数据。缺少曲长不推算整张时长。`officialTitle`、`officialArtist` 是数据库署名；展示沿用配置的标题和歌手。`url` 优先使用可用的平台关系，缺少时回退到发行页面，`urls` 保留匹配到的平台链接。
- `override` 可覆盖 `date`（字符串）、`genre`、`trackCount`、`duration`（秒）、`url`、`cover` 等；设为 `null` 清空。`cover` 是相对 `public/` 的本地路径，不是远程 URL。没有网络且不想查询时可手动建立一份本地 JSON 并通过 `localId` 引入。

## 权利和服务约束

- [MusicBrainz API](https://musicbrainz.org/doc/MusicBrainz_API) 面向非商业使用。串行请求间隔至少 1.1 秒，不要并行运行多个实例。复用项目时将 `MB_USER_AGENT` 设为带自己联系地址的 `MyArchive/1.0 (https://example.org/contact)`。商业用途需另询服务方。测试命令 `node --test scripts/fetch.test.mjs` 不访问网络。
- [MusicBrainz 数据许可](https://musicbrainz.org/doc/About/Data_License)：核心数据 CC0；[风格关联等补充数据](https://musicbrainz.org/doc/MusicBrainz_Database) 由 MusicBrainz contributors 提供，按 [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/) 署名、非商业并以相同许可分享。脚本在发行版及发行组中选择正票最多的风格，保留 `genreCredit` 和发行来源；另行发布含这些数据的图文时也请附上署名、许可与来源。
- [Cover Art Archive](https://musicbrainz.org/doc/Cover_Art_Archive) 提供存档访问，不授予作品再分发权。默认只保存来源信息；**请在确认有权下载、公开分发、制作并分享海报后**，才在对应条目设 `"coverAllowed": true` 启用 [官方 front-1200 接口](https://musicbrainz.org/doc/Cover_Art_Archive/API)。脚本等比转换成 WebP，不裁切。也可提供有权使用的本地图片。`public/` 下的旧文件也会发布，撤销授权或更换榜单后请清理不用的封面和缓存，并检查版本历史。缺失时不调用未知第三方服务。
- [iTunes Search API](https://performance-partners.apple.com/search-api) 对推广用途及商店标识有要求，因此这里不采用其宣传图片制作可下载海报。脚本不获取音频。
