# 交接：104 實機測試與修正

> 產生日期：2026-11-20｜基準：`main` @ `aaedeb1`｜交接給：Codex｜順序：1／5（最先做）
>
> 能存取 repo 的 agent：執行 `$handoff resume docs/handoff/01-104-live-test.md`（Claude Code 是 `/handoff resume docs/handoff/01-104-live-test.md`）。
>
> 這份文件可以單獨閱讀。如果你能存取 repo，專案規則檔（`AGENTS.md`）優先於這裡的摘要；兩者不一致時以規則檔為準。

## 專案簡介

jobdeck-tw 是 TypeScript + Playwright 的本機 MCP server（stdio），讓 Claude 用同一組工具操作台灣求職平台：104、Cake、Yourator、1111、LinkedIn。它在使用者的「B 電腦」（Windows）上開一個有視窗的 Chrome，用同一個 Chrome profile 保存所有平台的登入狀態。目前 104 已改寫成平台介面但還沒在真實網站實測；Cake、Yourator、1111、LinkedIn 只有骨架（網址判斷＋未驗證的搜尋網址，其他方法丟 `NotImplementedError`）。

## 你的任務

- **目標**：在 B 電腦對 104 真實網站實測 jobdeck 的 104 功能，修正發現的問題，並把每個工具的實測結果記錄下來。這是改寫後 104 第一次碰真實網站。
- **完成條件**：
  - 下表 7 項都在 B 電腦實測過，`docs/STATUS.md` 新增「104 實測紀錄」表格，每項寫日期、結果（通過／失敗＋原因）。
  - 實測發現的錯誤都有修正（或在 STATUS 記為已知問題並說明為什麼沒修）；能用純函式重現的錯誤要有測試。
  - `npm test` 與 `npx tsc --noEmit` 通過。

| # | 工具（MCP） | 實測方式 | 通過條件 |
| --- | --- | --- | --- |
| 1 | `jobs_check_session`（104） | 登入後呼叫 | `loggedIn: true` |
| 2 | `jobs_search`（`platforms: ["104"]`，關鍵字＋地點台北市） | 呼叫 | 有結果、`ignoredFilters` 為空、連結可開 |
| 3 | `jobs_get_details` | 用第 2 項的一筆網址 | 有標題、公司、內容；`isApplied` 正確 |
| 4 | `job104_get_apply_analysis` | 同一筆職缺 | 有分布資料；`totalBasis` 為 `exact` 或 `ambiguous`，`ambiguous` 時 `total` 為 `null` |
| 5 | `jobs_get_cover_letters` | 用任一 104 職缺網址 | 至少一個範本（帳號至少有「系統預設」） |
| 6 | `jobs_prepare_application`（未應徵的職缺，`screenshot: true`） | 使用者在場 | 新分頁停在應徵視窗、推薦信有填、**沒有送出**；之後再呼叫其他工具，這個分頁不被導航走；截圖存在 `.screenshots/` |
| 7 | `jobs_prepare_application`（已應徵過的職缺） | 使用者提供一個已應徵的職缺 | 回 `already_applied`，專用分頁被關掉 |

- **可以修改**：`src/platforms/job104/`、`src/core/`（只限實測發現的錯誤，獨立 commit）、`src/index.ts`（工具描述或錯誤處理）、`src/cli/`、`src/__tests__/`、`README.md`、`docs/STATUS.md`。
- **不要修改**：`NOTICE`；commit `25afb3c`；`src/platforms/cake/`、`yourator/`、`job1111/`、`linkedin/`（各有自己的交接任務）；`docs/handoff/` 裡其他交接文件。
- **接手前使用者要先完成**：
  - 在 B 電腦已執行 `npm install`、`npm run build`、`npm run login -- 104`（使用者回報 2026-11-16 已完成）。如果 104 登入已失效，請使用者重跑 `npm run login -- 104`。
  - 實測第 6、7 項時在場：準備一個**想投但還沒投**的職缺（代填後由使用者決定是否送出），和一個**已經應徵過**的職缺網址。
  - 測試期間只讓一個程序使用 Chrome profile（見「執行環境」）。

## 現況

### 已完成（和這個任務有關的）

- 104 模組已套進 `Platform` 介面（`src/platforms/job104/index.ts`），並修正承襲自原專案的 8 個問題：拼字、人數推估多解、已應徵判斷過寬、無條件刪除 `SingletonLock`、`dry_run` 改名 `screenshot`、失敗步驟回報（`failed_step`）、reload 訊息、代填視窗被其他工具蓋掉（改用專用分頁）。
- 這些修正都只有純函式測試和雲端的瀏覽器測試（Xvfb＋Chrome，只開空白頁）：確認了 Chrome 只啟動一次、各平台分頁分離、代填分頁不被重用、導航間隔有效、profile 使用中會被偵測到。
- 使用者回報（2026-11-16）：B 電腦已完成安裝與 104 登入，jobdeck 已接上 Claude 桌面版。**還沒有任何工具的實測結果。**

### 進行中（別人正在做，請避開）

無（2026-11-20 查詢：沒有開著的 PR）。`docs/handoff/` 裡還有 Cake、Yourator、1111、LinkedIn 的交接文件，排在這項之後。

### 已知問題、沒測過的部分

- 104 所有瀏覽器操作（搜尋 API 攔截、詳情 API 攔截、應徵視窗選擇器 `.apply-button__button`、`.apply-msg`、`.multiselect__option`、推薦信 textarea）都是原專案的寫法，改寫後還沒在真實網站跑過，可能已經跟 104 現在的頁面不符。
- 已應徵判斷改成：以職缺 API（`/api/jobs/{id}` 或 `/job/ajax/content/{id}`）的 `header.isApplied` 為準，沒攔截到時在同一分頁主動 fetch `/job/ajax/content/{id}`，再不行才看應徵按鈕文字。這條路徑沒實測過。
- `src/platforms/job104/tools/details.ts`：API 攔截逾時時改讀 DOM，這條備援路徑的 `isApplied` 固定回 `false`（承襲自原專案），不可靠。可以順便改成 `null`（`JobDetail.isApplied` 允許 `null`），但要先確認備援路徑實際會不會走到。
- Windows 上的 `SingletonLock` 處理（刪不掉就視為使用中）只在 Linux 測過邏輯，沒在 Windows 實測。
- B 電腦是 Node 20.14.0；雲端只在 Node 22 和 26 測過。

## 執行環境（一定要讀）

- **必須在 B 電腦本機執行**（Windows，專案在 `C:\Users\user\workspace\jobdeck-tw`，Node 20.14.0，使用者回報）。雲端環境連不到這些求職網站，也沒有使用者的登入狀態，看不到 Chrome 視窗。如果你跑在雲端或沙箱裡，停下來告訴使用者，改由使用者在 B 電腦執行你提供的步驟並回貼結果。
- **Chrome profile 同時只能被一個程序使用。** Claude 桌面版已經接了 jobdeck（使用者回報），它的 Chrome 開著時，你再跑 `npm run login` 或自己的測試腳本會得到 `ProfileInUseError`（設計如此，不要改成強制解鎖）。測試前請使用者關掉 jobdeck 開的 Chrome 視窗，或完全結束 Claude 桌面版（PowerShell：`Stop-Process -Name claude -Force`，確認 `Get-Process claude -ErrorAction SilentlyContinue` 沒有輸出）。
- **改完程式要重新編譯**：`npm run build`。Claude 桌面版要完全結束再重開才會載入新的 `build/`（或在對話中呼叫 `jobdeck_reload_server`）。桌面版實際讀的設定檔是 `%LOCALAPPDATA%\Claude-Data\claude_<id>\claude_desktop_config.json`。
- **登入一律由使用者在瀏覽器裡自己做**：`npm run login -- <平台>` 會開登入頁並等使用者按 Enter。不要要求使用者提供密碼，不要把帳號資料寫進程式、測試或文件。
- **實驗用腳本放 `scratch/`**（已在 `.gitignore`），用 `npx tsx scratch/<檔名>.ts` 執行，不要 commit。範例（直接呼叫平台方法，不經過 MCP）：

```ts
// scratch/try.ts
import { getPlatform } from '../src/core/registry';
import { runExclusive, closeBrowser } from '../src/core/browser';

(async () => {
    const p = getPlatform('104');
    const r = await runExclusive(p.id, () => p.search({ keyword: 'Java 工程師', location: '台北市' }));
    console.log(JSON.stringify(r, null, 2).slice(0, 3000));
    await closeBrowser();
})().catch(async e => { console.error(e); await closeBrowser(); process.exit(1); });
```

### 檢查結果（基準 commit 上）

在雲端（Linux、Node 22.23.4）於 `main` @ `aaedeb1` 執行：

| 檢查 | 結果 |
| --- | --- |
| `npm ci` | 通過，139 個套件 |
| `npm test` | 通過，9 組測試套件 |
| `npx tsc --noEmit` | 通過，0 錯誤 |
| `npm run build` | 通過 |

另外在 Node 26.13.0 上跑過同樣的檢查（2026-11-09），也都通過。B 電腦（Node 20.14.0）上的 `npm test` 結果未確認，開始前請先跑一次。

## 架構重點

```
src/
  index.ts                 MCP 入口：共用工具 jobs_*（依網址或 platforms 參數分派）＋ 104 專屬 job104_*
  core/types.ts            Platform 介面、SearchQuery、JobSummary、JobDetail、PrepareResult、NotImplementedError、hostMatches
  core/config.ts           PLATFORM_DEFAULTS（是否啟用、導航間隔）、jobdeck.config.json、環境變數
  core/browser.ts          getPlatformPage（每平台一個分頁）、openDedicatedPage（代填專用分頁）、navigate（排隊＋間隔）、runExclusive
  core/pacing.ts           waitForTurn：同平台兩次請求的最短間隔
  core/registry.ts         ALL_PLATFORMS、findPlatformByUrl、enabledPlatforms
  platforms/job104/        104 實作（index.ts 是 Platform 轉接層，tools/ 是各功能）
  platforms/shared/        skeleton.ts（骨架工廠）、filters.ts（ignoredFilters）、apply.ts（saveScreenshot）
  platforms/<id>/index.ts  cake、yourator、job1111、linkedin 骨架
  cli/login.ts             npm run login -- <平台…>
  __tests__/               純 tsx 測試腳本，由 runAllTests.ts 依序執行
```

`Platform` 介面（`src/core/types.ts`）：

```ts
interface Platform {
    id: '104' | 'cake' | 'yourator' | '1111' | 'linkedin';
    name: string;
    status: 'stable' | 'experimental';
    loginUrl: string;
    ownsUrl(url: string): boolean;                               // 只看 hostname
    checkSession(): Promise<SessionStatus>;                      // loggedIn: true / false / null（無法判斷）
    search(q: SearchQuery): Promise<PlatformSearchResult>;       // 不支援的條件列在 ignoredFilters
    getDetails(url: string): Promise<JobDetail>;                 // isApplied: true / false / null
    prepareApplication(args: PrepareArgs): Promise<PrepareResult>; // 絕不按送出
    getCoverLetters?(jobUrl: string): Promise<CoverLetterResult>;
}
```

- `PrepareResult.status`：`ready`（已代填，等人送出）、`already_applied`、`job_closed`、`needs_login`、`needs_human`（有問卷、上傳檔案等無法安全代填的步驟，停在那裡交給人）、`error`（要附 `failedStep`）。
- **平台方法裡不要呼叫 `runExclusive`**：`src/index.ts` 已經用 `runExclusive(p.id, ...)` 包住每次呼叫，方法內再包一次會卡死在同一個佇列。
- 導航一律用 `navigate(platformId, page, url)`，不要直接 `page.goto`（會跳過間隔）。頁內 API 請求前呼叫 `waitForTurn(platformId)`。
- 平台方法失敗時丟 `Error`（訊息要能讓使用者知道下一步），尚未實作的部分丟 `NotImplementedError`；`src/index.ts` 會把它們轉成工具錯誤。

## 相關程式與文件

| 檔案 | 為什麼要看 |
| --- | --- |
| `AGENTS.md` | 專案規則（本文件「必須遵守的規則」的來源） |
| `docs/STATUS.md` | 進度文件，要新增「104 實測紀錄」 |
| `src/platforms/job104/index.ts` | 104 的 `Platform` 轉接層（統一參數 ↔ 104 參數） |
| `src/platforms/job104/tools/search.ts` | 搜尋：攔截 `/jobs/search/api/jobs` 或 `/jobs/search/list` 回應 |
| `src/platforms/job104/tools/details.ts` | 詳情：攔截職缺 API，逾時改讀 DOM |
| `src/platforms/job104/tools/apply.ts` | 代填：專用分頁、`APPLY_STEPS`、已應徵判斷、絕不送出 |
| `src/platforms/job104/tools/letters.ts` | 讀推薦信範本（開應徵視窗讀下拉選單） |
| `src/platforms/job104/tools/applyAnalysis.ts`、`utils/applyAnalysis.ts` | 應徵分析與人數推估 |
| `src/platforms/job104/tools/session.ts` | 登入檢查（`pda.104.com.tw/my104`） |
| `src/platforms/job104/http.ts` | `fetchIn104`：頁內 fetch，避開 104 WAF 的 403 |
| `src/platforms/job104/utils/applied.ts` | 已應徵判斷的純函式 |
| `src/core/browser.ts`、`src/core/singletonLock.ts` | 分頁、排隊、profile 鎖 |
| `src/__tests__/applied.test.ts`、`applyAnalysis.test.ts` | 相關測試 |

## 2026-12-04 已先處理的部分

- `src/platforms/job104/tools/details.ts`：DOM 備援路徑與 API 缺欄位時，`isApplied` 改回 `null`（未知），不再回 `false`。上面「已知問題」裡的這一項已修，實測時確認備援路徑實際會不會走到即可。
- `src/platforms/job104/tools/apply.ts`：點擊應徵按鈕改用 `safeClick`（`src/platforms/shared/apply.ts`）；按鈕文字像最後送出時會拒絕點擊並回 `needs_human`。實測第 6 項時確認「我要應徵」按鈕沒有被誤擋。
- 新工具 `npm run inspect -- <網址>`：選擇器或 API 失效時，用它看 104 現在的頁面結構與 API 回應（存到 `.inspect/`，已 gitignore，可能含個人資料）。

## 參考寫法

- 修 104 的頁面選擇器或 API 網址時，在旁邊註解確認日期（例如 `// 2026-11-21 在 B 電腦確認`）。
- 能拆成純函式的判斷（例如 API 回應解析、按鈕文字判斷）照 `src/platforms/job104/utils/applied.ts` 拆出來，測試照 `src/__tests__/applied.test.ts`。
- 實測可以用兩種方式：(a) 在 `scratch/` 寫腳本直接呼叫平台方法（見「執行環境」的範例）；(b) 請使用者在 Claude 桌面版對話中呼叫工具，把回應貼給你。第 6、7 項建議用 (b)，因為使用者要看著畫面。

## 必須遵守的規則

摘錄自 `AGENTS.md`：

- **絕不替使用者按下最後的送出／應徵鍵**，任何平台都一樣。代填完停在畫面上交給人確認。
- 需要登入、帳號操作或機密時，請使用者在瀏覽器裡自己操作；不要要求密碼，也不要填假值。
- 應徵流程有無法安全代填的步驟（問卷、上傳檔案等）時，停在那一步，回傳 `needs_human` 並說明。
- 不要 commit：`.chrome-profile/`（等於所有平台的登入憑證）、`MY_PROFILE.md`、截圖目錄（`.screenshots/`）、`jobdeck.config.json`、`scratch/`。測試用的 JSON fixture 要先拿掉個人資料（姓名、email、電話、履歷內容）。
- 尚未在真實網站驗證的東西不要寫成能用：每一個網址、API、選擇器都要在 B 電腦實際確認過，並在程式註解寫上確認日期（例如 `// 2026-11-21 在 B 電腦確認`）。
- 不支援的搜尋條件要列在 `ignoredFilters`（用 `src/platforms/shared/filters.ts` 的 `ignoredFilters()`），不要靜默忽略。
- **LinkedIn 預設關閉**；導航間隔下限 10 秒（`src/core/config.ts`），不要調低。
- **出處**：`NOTICE` 不要改；不要改寫或壓縮 `25afb3c`（原樣匯入原專案的 commit）；從原專案改來的檔案開頭保留來源註解；文件自己寫，不沿用原專案 README 的文案。
- **分支與合併**：不直接 push 到 `main`；開分支（建議 `fix/104-live-test`）、發 PR，由使用者合併。
- **push 前必須通過**：`npm test` 與 `npx tsc --noEmit`。
- **測試**：新測試照 `src/__tests__/search.test.ts` 的格式（tsx 腳本＋自訂 `assert`），並加進 `src/__tests__/runAllTests.ts` 的 `testFiles`。網站相關的邏輯盡量拆成純函式（例如「API JSON → JobSummary」），用去識別化的 fixture 測。
- **Commit**：Conventional Commits（`feat:`、`fix:`、`refactor:`、`docs:`、`chore:`），一個 commit 一件事；檔案搬移用 `git mv`，搬移與修改分開 commit。
- **PR 說明**：寫出實際跑過的檢查與結果，以及在 B 電腦實測了哪些工具、結果如何。
- **進度**記在 `docs/STATUS.md`，文件語言繁體中文。

## 相關決定

- 一個 MCP server 涵蓋所有平台（使用者明確要求只開一個 server）。
- 維持本機 stdio＋有視窗的 Chrome，不搬到雲端：遠端無頭瀏覽器容易被平台的 WAF 擋，而且代填後人看不到視窗、無法親手送出。
- 不再支援 headless 模式。
- 是否啟用、導航間隔等預設值只放在 `src/core/config.ts` 的 `PLATFORM_DEFAULTS`，不放在 `Platform` 介面上（避免兩份來源和循環 import）。
- 所有平台共用一個 Chrome profile；Chrome profile 使用中時回報錯誤，不強制刪除 `SingletonLock`。
- repo 先維持私人；LICENSE 與通知原作者由使用者決定，不在這些任務範圍內。

想推翻任何一項時，先停下來在 PR 說明，不要直接改。

## 遇到不確定的事

- 需要登入、設定值、後台操作或機密時：停下來，列出需要使用者做什麼，不要猜或填假值。
- 平台要求的操作超出「代填」（例如必須先回答問卷、上傳履歷檔、付費功能）：回傳 `needs_human`，不要自動處理。
- 遇到驗證碼、異常登入警告或帳號被限制的跡象：立刻停止所有自動操作，告訴使用者，不要嘗試繞過。
- 要改 `src/core/` 的共用程式、已記錄的決定或 `AGENTS.md`：在 PR 說明中提出理由，由使用者決定；`src/core/` 的修改獨立成一個 commit。

## 完成後

- 發 PR，說明照「必須遵守的規則」的格式，寫出實際跑過的檢查與結果、在 B 電腦實測的工具與結果。
- 更新 `docs/STATUS.md`：已完成、下一步、已知問題、新增「104 實測紀錄」表格。
- 在同一個 PR 刪除這份交接文件（`docs/handoff/01-104-live-test.md`）；`docs/handoff/` 裡其他任務的交接文件不要動。
