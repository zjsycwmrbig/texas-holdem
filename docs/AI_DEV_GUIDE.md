# 河牌社开发说明

本指南供接手此模板仓库的 AI Coding Agent 快速查阅。

## 1. 必做项（平台索引强校验）
- 修改 `game.manifest.json`：
  - `id`: 必须为 `<owner>/<repo>`
  - `locales`: 至少包含 `defaultLocale` 对应的 `name` 与 `summary`
  - `logo`: 相对路径图标文件必须真实存在
  - `modes`: 必须声明 `"singleplayer"` 和/或 `"lan"`
  - `tags`: 1–8 个小写 `kebab-case` 标签
- 本地运行 `node scripts/validate-manifest.mjs` 验证通过。

## 2. 多仓库本地存储隔离（强烈建议）
同一 GitHub 账号下的多个游戏仓库共享 `https://<owner>.github.io` 域名，浏览器存储必须与 `<owner>/<repo>` 绑定：
- 直接使用内置的 `src/lib/repo-storage.js`（已自动读取 `game.manifest.json -> id` 构造 `aigame:<owner>/<repo>:` 前缀）。
- 若自行使用 `IndexedDB`，数据库名请命名为 `aigame__<owner>__<repo>`。

## 3. 存档导入导出与云存档（可选）
- `src/lib/repo-storage.js` 已内置 `exportJSON` / `parseImportJSON`，导入时会自动核对 `repoId` 防止误导入其他游戏的存档。
- 若需云存档，建议写入玩家自己的 **Private Gist**（文件名：`aigame-save__<owner>__<repo>.json`），避免污染游戏仓库。

## 4. 好友房

- 保持四位数字码、房主校验与每个客端单独裁剪的牌局视图。不要广播原始牌局或底牌。
- 本仓库的 `src/lib/lan-webrtc.js` 保留模板的信令和直连机制，取消经共享主题转发应用消息。切勿回退到共享频道发送玩家手牌。
- `npm start` 通过本地信令建立 WebRTC 数据通道，`npm start -- --lan` 可供同一网络的设备连接。静态页面使用模板 MQTT 信令。部署和接口配置见根目录 README。
- 提交前运行 `npm test`。改动联机逻辑时用分开的浏览器窗口测试加入、出牌、摊牌、换座及离桌。
