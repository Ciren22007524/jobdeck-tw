# jobdeck-tw 進度

> 最後更新：2026-12-09

jobdeck-tw 是一個 MCP server，讓 Claude 透過同一個入口操作台灣的求職平台（104、Cake、Yourator、1111、LinkedIn）：搜尋職缺、讀 JD、代填應徵表單（最後送出一律由人按）。104 模組改寫自 [YuJunWang/104-job-hunter-mcp](https://github.com/YuJunWang/104-job-hunter-mcp)（ISC，出處見 `NOTICE`）。協作規則見 `AGENTS.md`。

## 已完成

- `2e90773`：原樣匯入原專案 `src/`、`tsconfig.json`、`package.json`、lockfile、`.gitignore`，加上 `NOTICE`。
- 多平台架構（分支 `claude/ecstatic-bohr-9jzfon`）：
  - `src/core/`：`Platform` 介面、設定檔（`jobdeck.config.json` + 環境變數）、每平台導航間隔、共用 Chrome（單一啟動、每平台一個分頁與排隊鎖、代填專用分頁）、平台清單與網址判斷。
  - 共用工具 `jobs_list_platforms`、`jobs_check_session`、`jobs_search`、`jobs_get_details`、`jobs_prepare_application`、`jobs_get_cover_letters`；104 專屬工具 `job104_*`；`jobdeck_reload_server`。
  - 104 模組套進平台介面，修正承襲自原專案的 8 個問題：拼字、人數推估多解、已應徵判斷過寬、無條件刪除 SingletonLock、`dry_run` 改名 `screenshot`、失敗步驟回報、reload 訊息、代填視窗被其他工具蓋掉。
  - Cake、Yourator、1111、LinkedIn 骨架：網址判斷與搜尋網址（未驗證），其他方法回報尚未實作。LinkedIn 預設關閉、間隔下限 10 秒。
  - 多平台登入 `npm run login -- <平台…>`、`npm run check`。
  - README、AGENTS.md。
  - 檢查：`npm test`（9 組）與 `npx tsc --noEmit` 通過；MCP server 啟動後列出 12 個工具；在雲端用 Xvfb + Chrome 驗證單一啟動、分頁分離、代填分頁不被重用、導航間隔、profile 使用中偵測。
  - 已合併：[Ciren22007524/jobdeck-tw#2](https://github.com/Ciren22007524/jobdeck-tw/pull/2)（`main` @ `a654f53`）。
- B 電腦環境（使用者回報，2026-11-16）：Windows、Node 20.14.0、IntelliJ。已在專案目錄完成 `npm install`、`npm run build`、`npm run login -- 104`；jobdeck 已接上 Claude 桌面版（Settings → Developer 顯示 jobdeck）。桌面版實際讀取的設定檔是 `%LOCALAPPDATA%\Claude-Data\claude_<id>\claude_desktop_config.json`，不是 `%APPDATA%\Claude`。

- Cake（部分，2026-12-01 在雲端用真實網站確認，未登入狀態）：
  - `search`：`/jobs/<關鍵字>?page=N`，解析頁面的 `__NEXT_DATA__`；只支援關鍵字與頁數，其他條件列在 `ignoredFilters`（結果可能含海外職缺）。
  - `getDetails`：`/companies/<公司>/jobs/<職缺>`，含工作內容、條件、薪資、地點、遠端、應徵問題數；`isApplied` 回 `null`。
  - `checkSession`：依 `auth.kickoff.user` 判斷；只確認過「未登入」的情況。
  - `prepareApplication` 仍是 `NotImplementedError`。
  - 雲端 Chrome 開關鍵字搜尋頁時會先遇到 Cloudflare 驗證（403），瀏覽器會自動通過；程式改為等頁面資料出現，最多 30 秒。
  - 已透過 MCP server 實際呼叫 `jobs_search`（含中文關鍵字）、`jobs_get_details`、`jobs_check_session`、`jobs_prepare_application`（回「尚未實作」）驗證。
- 修正：MCP client 斷線後 server 不會結束，Chrome 也一直開著並佔住 profile，下次啟動會得到「profile 使用中」。現在 stdin 結束或收到 SIGINT／SIGTERM 時會關掉 Chrome 並結束（2026-12-01 在雲端驗證）。

- 開發工具與共用元件（2026-12-04，雲端無法連到 Yourator／1111／104，先把不需要網站的部分做好）：
  - `npm run inspect -- <網址>`：用共用 Chrome 開頁面，記錄 JSON 回應與內嵌資料（`__NEXT_DATA__`、ld+json、`window.__NUXT__` 等），存到 `.inspect/`（已 gitignore）。已在 Cake 搜尋頁（含 Cloudflare 驗證）與職缺頁實測。
  - `src/platforms/shared/jobPosting.ts`：schema.org `JobPosting` → 職缺詳情的共用解析器；在 Cake 真實職缺頁上與專屬解析結果一致。尚未接到其他平台。
  - `src/platforms/shared/pageData.ts`、`text.ts`：從 Cake 抽出的共用工具（讀內嵌 JSON、HTML 轉文字、薪資格式）。
  - `src/platforms/shared/apply.ts`：`safeClick`（按鈕文字像最後送出就拒絕點擊）、`ApplyFlow`（代填步驟與結果）。104 的應徵按鈕點擊已改用 `safeClick`。
  - 104：`isApplied` 在 DOM 備援路徑與 API 缺欄位時改回 `null`（未知）。
- CI（2026-12-09）：`.github/workflows/ci.yml` 在每個 PR 與 `main` 跑 `npx tsc --noEmit`、`npm test`、`npm run build`（Node 20，不下載瀏覽器）；README 加上 CI badge。

- Yourator、1111、Cake 修正、登入工具（2026-12-09，在使用者電腦上用 jobdeck 的 Chrome 對真實網站確認，未登入狀態）：
  - Yourator：`search` 在頁內呼叫 `/api/v4/jobs`（`term[]`、`page`、`area[]` 地區代碼、`sort=newest`、`remote_work[]`），沒有總筆數；`getDetails` 用頁面的 JobPosting 加上「工作內容／條件要求／員工福利／薪資範圍」區塊；`checkSession` 只確認過「未登入」（導覽列有「登入」「註冊」）。登入網址改為 `/users/sign_in`（`/user/sign_in` 是 404）。
  - 1111：Nuxt 3，資料在 `__NUXT_DATA__`（`shared/nuxtData.ts` 還原 devalue 格式）。`search`：`/search/job?page=N&ks=…&c0=縣市代碼,…`，支援地點與排除置頂，排序參數未確認；`getDetails`：`data.getJobs`；`checkSession`：`data.user`（只確認過未登入）。進站有 1111 自己的背景驗證與 Turnstile，jobdeck 的 Chrome 會自動通過；Claude 桌面版的內建瀏覽器過不了。
  - Cake：搜尋結果依職缺地點在本頁過濾、摘要截到 300 字。這次在使用者電腦上搜尋頁遇到 Cloudflare 勾選驗證，修正後的搜尋尚未實測（登入檢查有實測）。
  - 新工具 `jobs_open_login`：在 jobdeck 的 Chrome 開各平台登入頁，不用另外跑 `npm run login`。
  - 共用：`truncateText`、`matchesLocation`、`fetchJsonInPage`、`unflattenNuxtData`；JobPosting 的地點不再重複城市名稱。
  - 已透過 MCP 實測：Yourator `jobs_search`（地點＋排序）、`jobs_get_details`、`jobs_check_session`；1111 `jobs_search`（台中＋彰化）、`jobs_get_details`、`jobs_check_session`；Cake `jobs_check_session`。

- 分頁規則與執行紀錄（2026-12-09）：
  - 每個平台一個自動分頁＋最多一個「待處理」分頁（登入、代填），管理頁只有一個；分頁標題加平台前綴（在雲端用 Chrome 確認網站改標題後前綴會補回）。
  - `.jobdeck/activity.jsonl`（最近 500 筆）與 `.jobdeck/pending.json`；新工具 `jobdeck_get_activity`、`jobdeck_resolve_pending`。代填成功會加入待送出清單；同平台再次代填會在 warnings 提醒前一筆被取代。
  - 管理頁 `jobdeck_open_dashboard`；Cake 搜尋改用網站的地點篩選 `location_list[i]`。

## 進行中

無。

## 下一步

每一項都有對應的交接文件（`docs/handoff/`），建議依序做、一項合併後再做下一項：

1. **在 B 電腦實測 104**（`docs/handoff/01-104-live-test.md`）（需使用者在場登入）：`npm run login -- 104` 後實測 `jobs_search`、`jobs_get_details`、`jobs_prepare_application`（確認代填分頁、已應徵判斷、失敗步驟訊息）、`jobs_get_cover_letters`、`job104_get_apply_analysis`。雲端環境連不到 104，以上都還沒在真實網站跑過。
2. Cake 剩下的部分（`docs/handoff/02-cake.md`）：在 B 電腦登入後確認登入狀態判斷、已應徵狀態，實作代填應徵。
3. Yourator、1111 的代填應徵與已登入狀態：需使用者先登入，在真實網站走過應徵流程後實作（`docs/handoff/03-yourator.md`、`04-1111.md`）。
4. LinkedIn 模組：同上，最後做；維持預設關閉（`docs/handoff/05-linkedin.md`）。
5. （使用者決定）確認沒問題後通知原作者；考慮把 bug 修正回饋成 PR 給原專案。
6. ~~公開 repo 前補 LICENSE~~（已完成，原作者已在 YuJunWang/104-job-hunter-mcp#1 確認）。

## 已知問題、沒測過的部分

- 104 所有瀏覽器操作在這次改寫後都還沒在真實網站測過（見下一步 1）。
- LinkedIn 的搜尋網址是依公開網址格式推測，未驗證。
- Cake、Yourator、1111 的「已登入」狀態與是否已應徵還沒在登入狀態下確認。
- 不再支援 headless 模式：一律開有視窗的 Chrome（代填後要給人看）。
- 同一個 Chrome profile 同時只能被一個程序使用：Claude 桌面版的 jobdeck 開著 Chrome 時，另外跑 `npm run login` 或第二個 jobdeck 會得到「profile 使用中」錯誤（設計如此）。
