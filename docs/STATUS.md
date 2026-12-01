# jobdeck-tw 進度

> 最後更新：2026-11-20

jobdeck-tw 是一個 MCP server，讓 Claude 透過同一個入口操作台灣的求職平台（104、Cake、Yourator、1111、LinkedIn）：搜尋職缺、讀 JD、代填應徵表單（最後送出一律由人按）。104 模組改寫自 [YuJunWang/104-job-hunter-mcp](https://github.com/YuJunWang/104-job-hunter-mcp)（ISC，出處見 `NOTICE`）。協作規則見 `AGENTS.md`。

## 已完成

- `25afb3c`：原樣匯入原專案 `src/`、`tsconfig.json`、`package.json`、lockfile、`.gitignore`，加上 `NOTICE`。
- 多平台架構（分支 `claude/ecstatic-bohr-9jzfon`）：
  - `src/core/`：`Platform` 介面、設定檔（`jobdeck.config.json` + 環境變數）、每平台導航間隔、共用 Chrome（單一啟動、每平台一個分頁與排隊鎖、代填專用分頁）、平台清單與網址判斷。
  - 共用工具 `jobs_list_platforms`、`jobs_check_session`、`jobs_search`、`jobs_get_details`、`jobs_prepare_application`、`jobs_get_cover_letters`；104 專屬工具 `job104_*`；`jobdeck_reload_server`。
  - 104 模組套進平台介面，修正承襲自原專案的 8 個問題：拼字、人數推估多解、已應徵判斷過寬、無條件刪除 SingletonLock、`dry_run` 改名 `screenshot`、失敗步驟回報、reload 訊息、代填視窗被其他工具蓋掉。
  - Cake、Yourator、1111、LinkedIn 骨架：網址判斷與搜尋網址（未驗證），其他方法回報尚未實作。LinkedIn 預設關閉、間隔下限 10 秒。
  - 多平台登入 `npm run login -- <平台…>`、`npm run check`。
  - README、AGENTS.md。
  - 已合併：[Ciren22007524/jobdeck-tw#2](https://github.com/Ciren22007524/jobdeck-tw/pull/2)（`main` @ `aaedeb1`）。
- B 電腦環境（使用者回報，2026-11-16）：Windows、Node 20.14.0、IntelliJ。已在專案目錄完成 `npm install`、`npm run build`、`npm run login -- 104`；jobdeck 已接上 Claude 桌面版（Settings → Developer 顯示 jobdeck）。桌面版實際讀取的設定檔是 `%LOCALAPPDATA%\Claude-Data\claude_<id>\claude_desktop_config.json`，不是 `%APPDATA%\Claude`。
  - 檢查：`npm test`（9 組）與 `npx tsc --noEmit` 通過；MCP server 啟動後列出 12 個工具；在雲端用 Xvfb + Chrome 驗證單一啟動、分頁分離、代填分頁不被重用、導航間隔、profile 使用中偵測。

## 進行中

無。

## 下一步

每一項都有對應的交接文件（`docs/handoff/`），建議依序做、一項合併後再做下一項：

1. **在 B 電腦實測 104**（`docs/handoff/01-104-live-test.md`）（需使用者在場登入）：`npm run login -- 104` 後實測 `jobs_search`、`jobs_get_details`、`jobs_prepare_application`（確認代填分頁、已應徵判斷、失敗步驟訊息）、`jobs_get_cover_letters`、`job104_get_apply_analysis`。雲端環境連不到 104，以上都還沒在真實網站跑過。
2. Cake、Yourator、1111 模組：在 B 電腦對真實網站確認網址、API 與頁面結構後實作 `checkSession`、`search`、`getDetails`、`prepareApplication`（`docs/handoff/02-cake.md`、`03-yourator.md`、`04-1111.md`）。
3. LinkedIn 模組：同上，最後做；維持預設關閉（`docs/handoff/05-linkedin.md`）。
4. （使用者決定）確認沒問題後通知原作者；考慮把 bug 修正回饋成 PR 給原專案。
5. （使用者決定）公開 repo 前補 LICENSE。

## 已知問題、沒測過的部分

- 104 所有瀏覽器操作在這次改寫後都還沒在真實網站測過（見下一步 1）。
- 四個新平台的搜尋網址是依公開網址格式推測，未驗證。
- `jobs_get_details` 在 104 API 攔截逾時時會改讀 DOM，這條備援路徑的 `isApplied` 固定回 `false`（承襲自原專案），不可靠。
- 不再支援 headless 模式：一律開有視窗的 Chrome（代填後要給人看）。
- 同一個 Chrome profile 同時只能被一個程序使用：Claude 桌面版的 jobdeck 開著 Chrome 時，另外跑 `npm run login` 或第二個 jobdeck 會得到「profile 使用中」錯誤（設計如此）。
- 遠端還留著已合併的分支 `handoff-multi-platform`、`claude/ecstatic-bohr-9jzfon`；雲端 session 沒有刪除權限，需使用者在 GitHub 刪除。
