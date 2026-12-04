# 交接：Cake 平台（登入後的部分）

> 產生日期：2026-11-20｜基準：`main` @ `aaedeb1`｜交接給：Codex｜順序：2／5（104 實測之後）
>
> 能存取 repo 的 agent：執行 `$handoff resume docs/handoff/02-cake.md`（Claude Code 是 `/handoff resume docs/handoff/02-cake.md`）。
>
> 這份文件可以單獨閱讀。如果你能存取 repo，專案規則檔（`AGENTS.md`）優先於這裡的摘要；兩者不一致時以規則檔為準。

## 專案簡介

jobdeck-tw 是 TypeScript + Playwright 的本機 MCP server（stdio），讓 Claude 用同一組工具操作台灣求職平台：104、Cake、Yourator、1111、LinkedIn。它在使用者的「B 電腦」（Windows）上開一個有視窗的 Chrome，用同一個 Chrome profile 保存所有平台的登入狀態。目前 104 已改寫成平台介面但還沒在真實網站實測；Cake、Yourator、1111、LinkedIn 只有骨架（網址判斷＋未驗證的搜尋網址，其他方法丟 `NotImplementedError`）。

## 你的任務

- **目標**：Cake 的搜尋、職缺詳情、未登入判斷已經完成（見「已完成」）。剩下需要登入才能做的部分：確認登入狀態判斷、讀出已應徵狀態、實作 `prepareApplication`；帳號支援推薦信範本的話可加 `getCoverLetters`（選做）。
- **完成條件**：
  - 在 B 電腦用使用者的登入狀態實測：`jobs_check_session`（cake）回 `loggedIn: true`；`jobs_get_details` 在已應徵的職缺回 `isApplied: true`、未應徵回 `false`（如果頁面資料看得出來；看不出來就維持 `null` 並在 STATUS 說明）；`jobs_prepare_application` 在專用分頁停在應徵畫面、**沒有送出**，遇到問卷（`extra.applicationQuestions > 0`）或上傳檔案時回 `needs_human`。
  - 順便在 B 電腦確認登入狀態下 `jobs_search`、`jobs_get_details` 仍正常。
  - 解析網站回應的邏輯拆成純函式，有去識別化 fixture 的測試，並加進 `runAllTests.ts`。
  - `npm test` 與 `npx tsc --noEmit` 通過。
  - `status` 維持 `'experimental'`；改成 `'stable'` 由使用者在實際用過後決定。
- **可以修改**：`src/platforms/cake/`（可新增檔案）、`src/platforms/shared/`（只能新增共用工具，不改既有行為）、`src/__tests__/`（新增 cake 相關測試）、`src/__tests__/runAllTests.ts`、`README.md` 的平台支援表中 Cake 那一列、`docs/STATUS.md`。
- **不要修改**：`NOTICE`、commit `25afb3c`、`src/platforms/job104/`（104 有自己的任務）、其他平台的目錄、`src/core/`（真的必須改時見「遇到不確定的事」）、`docs/handoff/` 裡其他交接文件。
- **接手前使用者要先完成**：
  - 前一項交接任務的 PR 已合併（建議依序做，避免 `docs/STATUS.md` 和 `runAllTests.ts` 衝突）。
  - 在 B 電腦有 Cake 帳號並已登入：關掉 jobdeck 的 Chrome 後執行 `npm run login -- cake`，在瀏覽器裡自己登入、回到終端機按 Enter。
  - 實測代填時在場：代填完的應徵畫面要由使用者確認後關掉或自己送出。

## 現況

### 已完成（和這個任務有關的）

- 2026-12-01 在雲端用真實網站（未登入）完成並驗證：
  - `src/platforms/cake/parse.ts`：解析頁面 `<script id="__NEXT_DATA__">` 的純函式。搜尋頁結構是 `props.pageProps.initialState.jobSearch`（`activeFilterKey` → `viewsByFilterKey[key].pageMap[page]` → `entityByPathId`）；職缺頁是 `props.pageProps.job`（不存在時為 `null`，HTTP 404）與 `props.pageProps.company`；登入狀態看 `props.pageProps.initialState.auth.kickoff.user`（未登入為 `null`）。
  - `src/platforms/cake/index.ts`：`search`（`/jobs/<關鍵字>?page=N`，只支援關鍵字與頁數）、`getDetails`、`checkSession`；`prepareApplication` 仍丟 `NotImplementedError`。導航後等 `#__NEXT_DATA__` 出現最多 30 秒，因為關鍵字搜尋頁第一次會回 403 的 Cloudflare 驗證，瀏覽器通過後才載入真正的頁面。
  - `src/__tests__/cake.test.ts`：fixture 依真實結構手寫，公司與職缺皆為虛構。
  - `getDetails` 的 `isApplied` 目前固定回 `null`，因為未登入時頁面不帶應徵狀態；`extra.applicationQuestions` 是應徵問題數。
- 已在 `src/core/registry.ts` 註冊；`src/core/config.ts` 的 `PLATFORM_DEFAULTS` 已有 cake 的預設值。
- 共用工具 `jobs_*` 已會依網址分派到這個平台；`jobs_search` 遇到 `NotImplementedError` 會列在 `notImplemented`。
- `src/__tests__/platforms.test.ts` 測了網址判斷與搜尋網址組裝；改了搜尋網址格式後要一起更新這個測試。

### 進行中（別人正在做，請避開）

無（2026-11-20 查詢：沒有開著的 PR）。`docs/handoff/` 裡還有其他平台的交接文件，可能由另一個 agent 依序處理；不要碰其他平台的目錄。

### 已知問題、沒測過的部分

- **登入後的頁面資料沒看過**：`auth.kickoff.user` 有值時判斷為已登入，這只是推論；應徵狀態可能在 `props.pageProps.job` 或其他欄位，要登入後實際看 `__NEXT_DATA__` 才知道。
- 應徵流程（按鈕、表單、履歷選擇、問卷）完全沒看過。
- 登入頁網址已改成 `https://www.cake.me/users/sign-in`（2026-12-01 確認回 200；舊的 `/users/sign_in` 會轉過去），但登入流程本身沒測過。
- 職缺頁的 `company` 物件含徵才聯絡人的姓名、電話、email：只取 `name`、`path`，不要放進回傳結果或 fixture。
- 地點、薪資、遠端等篩選的網址格式未確認，目前全部列在 `ignoredFilters`；搜尋結果可能含海外職缺。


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
| `docs/STATUS.md` | 進度文件，完成後要更新 |
| `src/core/types.ts` | `Platform` 介面與回傳型別 |
| `src/platforms/cake/index.ts` | 要改寫的骨架 |
| `src/platforms/shared/skeleton.ts` | 骨架工廠，改寫後這個平台就不再用它 |
| `src/platforms/shared/filters.ts` | `ignoredFilters()` |
| `src/platforms/shared/apply.ts` | `saveScreenshot()` |
| `src/platforms/job104/index.ts` | 轉接層範例：統一參數 → 平台參數、平台結果 → `JobSummary` |
| `src/platforms/job104/tools/search.ts` | 攔截搜尋 API 回應的寫法 |
| `src/platforms/job104/tools/apply.ts` | 代填流程範例：專用分頁、步驟追蹤（`failed_step`）、`warnings`、絕不送出 |
| `src/core/browser.ts` | `getPlatformPage`、`openDedicatedPage`、`navigate` |
| `src/__tests__/platforms.test.ts` | 網址判斷與搜尋網址的現有測試 |
| `src/__tests__/search.test.ts` | 測試格式範本 |

## 可以直接用的共用工具（2026-12-04 新增）

開始之前先看這些，很多事不用從頭寫：

| 工具 | 位置 | 用途 |
| --- | --- | --- |
| `npm run inspect -- <網址> [--wait=秒數]` | `src/cli/inspect.ts` | 用共用 Chrome（你的登入狀態）開頁面，記錄所有 JSON 回應、`__NEXT_DATA__`、ld+json、`window.__NUXT__` 等內嵌資料、HTML 與職缺連結，存到 `.inspect/`（已 gitignore，可能含個人資料）。遇到驗證頁會等最多 30 秒。**第一步就用它看網站結構。** |
| `readJsonLd`、`findJobPosting`、`jobPostingToDetail` | `src/platforms/shared/jobPosting.ts` | 職缺頁有 schema.org `JobPosting`（inspect 會標出來）時，`getDetails` 幾行就能完成。已在 Cake 真實頁面上確認與專屬解析結果一致。 |
| `openAndReadEmbeddedJson` | `src/platforms/shared/pageData.ts` | 開頁面、等內嵌 JSON（預設 `#__NEXT_DATA__`）出現再讀，處理驗證頁。Cake 用的就是它。 |
| `htmlToText`、`formatSalaryRange` | `src/platforms/shared/text.ts` | 職缺內容 HTML 轉文字、薪資格式統一。 |
| `safeClick`、`isFinalSubmitText` | `src/platforms/shared/apply.ts` | **代填流程的點擊一律用 `safeClick`**：按鈕文字像最後送出就拒絕點擊。 |
| `ApplyFlow` | `src/platforms/shared/apply.ts` | 代填流程的步驟追蹤與結果（`ready`／`stop`／`fail`）；被 `safeClick` 擋下會自動變成 `needs_human`。 |

建議流程：`npm run login -- <平台>` → `npm run inspect -- <搜尋頁網址> <職缺頁網址>` → 從 `.inspect/` 找資料所在位置 → 寫純函式解析器＋去識別化 fixture 測試 → 接進平台物件。

## 參考寫法

- 平台物件照 `src/platforms/job104/index.ts`：一個 `export const cake: Platform = { ... }`，名稱維持現在的匯出名稱，`registry.ts` 就不用改。
- 搜尋：先用 `navigate('cake', page, url)` 開搜尋頁，同時用 `page.on('response', ...)` 攔截 JSON（照 `src/platforms/job104/tools/search.ts`，記得逾時與 `page.off`）；沒有 API 才讀 DOM。
- 代填：用 `openDedicatedPage()` 開新分頁，步驟追蹤與錯誤回報照 `src/platforms/job104/tools/apply.ts` 的 `APPLY_STEPS`／`failed_step`／`warnings`；已應徵、職缺關閉、未登入分別回 `already_applied`、`job_closed`、`needs_login`（並關掉專用分頁），`ready` 時保留分頁。
- 測試：新增 `src/__tests__/cake.test.ts`，格式照 `src/__tests__/search.test.ts`，fixture 直接寫在測試檔裡（已去識別化）。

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
- **分支與合併**：不直接 push 到 `main`；開分支（建議 `feat/cake`）、發 PR，由使用者合併。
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
- 更新 `docs/STATUS.md`：已完成、下一步、已知問題；README 的平台支援表把 Cake 改成實際狀態。
- 在同一個 PR 刪除這份交接文件（`docs/handoff/02-cake.md`）；`docs/handoff/` 裡其他任務的交接文件不要動。
