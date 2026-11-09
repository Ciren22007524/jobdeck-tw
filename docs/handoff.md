# 交接：多平台架構 + 104 模組改寫

> 產生日期：2026-11-09｜基準：`main` @ `25afb3c`｜交接給：Claude Code
>
> 能存取 repo 的 agent：執行 `/handoff resume`。
>
> 這份文件可以單獨閱讀。repo 目前沒有 AGENTS.md / CLAUDE.md 規則檔；進度文件是 `docs/STATUS.md`，兩者不一致時以使用者當下的指示為準。

## 專案簡介

jobdeck-tw 是 TypeScript + Playwright 的本機 MCP server（stdio），讓 Claude 用同一個入口操作台灣求職平台：104、Cake、Yourator、1111、LinkedIn。目前 `main` 只有原樣匯入的 104 模組（來自 YuJunWang/104-job-hunter-mcp@97af91c，ISC），尚未改寫。實際執行環境是使用者的「B 電腦」（專門跑這個專案的另一台電腦，有 Chrome 與 Node 20+）。

## 你的任務

- **目標**：把單一平台的 104 專案改成多平台架構，提供統一工具；104 模組套進平台介面並修正已知問題；其他四個平台先建骨架。
- **完成條件**：
  - `npm test` 與 `npx tsc --noEmit` 通過，新增測試涵蓋：平台路由（網址判斷屬於哪個平台）、人數推估多解、已應徵判斷、搜尋網址組裝。
  - MCP server 啟動後能列出統一工具與 104 專屬工具。
  - 104 的搜尋、詳情、代填應徵在 B 電腦上實測可用（需使用者在場登入）。
- **可以修改**：`src/` 全部、`package.json`、`tsconfig.json`、`.gitignore`、`docs/STATUS.md`；新增 `README.md`、`AGENTS.md`、`jobdeck.config.example.json`。
- **不要修改**：`NOTICE`（出處聲明）；不要改寫或壓縮 `25afb3c` 這個匯入 commit，它用來證明哪些是原作者的程式碼。
- **接手前使用者要先完成**：在 B 電腦用 Claude Code 開這個 repo（需要 Chrome、Node.js 20+、Git）。四個新平台的實作需要使用者在 B 上登入各平台帳號。

## 現況

### 已完成（和這個任務有關的）

- `25afb3c`：原樣匯入原專案的 `src/`、`tsconfig.json`、`package.json`、`package-lock.json`、`.gitignore`，並新增 `NOTICE`。

### 進行中（別人正在做，請避開）

無。

### 已知問題、沒測過的部分

承襲自原專案，這次任務要修：

1. **拼字**：「Hit-in-the-loop」→ Human-in-the-loop（程式訊息與文件）。
2. **人數推估多解**：`src/utils/applyAnalysis.ts` 的 `inferApplicantCount` 取最小候選當 `total`。但若 n 符合所有百分比，2n、3n 必定也符合（比例相同、四捨五入結果相同），所以只要 2×最小候選 ≤ 區間上限就一定多解。已實測：真實 40 人、百分比 50/50、25/75、20/80，候選為 `[40, 60, 80, 100, 120]`。改法：候選只有一個時才標 `exact`；否則回傳 `totalMin`（最小可能人數）、候選清單、`totalBasis: 'ambiguous'`，`count` 依 `totalMin` 計算時要標明是下限。
3. **已應徵判斷過寬**：`src/tools/apply.ts` 的 `div:has-text("已應徵")` 會比對到任何祖先 div；`[class*="applied"]` 太廣。以攔截到的 API `isApplied` 為主，DOM 判斷只看應徵按鈕本身的文字。
4. **SingletonLock**：`src/browser.ts` 無條件刪除。Linux/macOS 的 SingletonLock 是指向 `主機名-PID` 的 symlink，應先判斷該 PID 是否仍存活，存活就報錯「profile 使用中」而不是刪除。
5. **`dry_run` 名稱誤導**：一般模式也不會送出，唯一差別是截圖。統一工具改用 `screenshot: boolean`。
6. **錯誤訊息**：`prepareApplication` 任何步驟失敗都回「無法點擊我要應徵按鈕」，改成記錄失敗在哪個步驟。
7. **`job104_reload_server`** 訊息寫死 Antigravity，改成通用說法。
8. **代填後視窗被蓋掉**：所有工具共用一個 page，代填應徵後只要再呼叫任何工具就會導航離開應徵視窗。改成代填應徵開一個專用分頁，之後的工具不碰它。

沒測過：Cake、Yourator、1111、LinkedIn 的任何網址、API、選擇器都還沒在真實網站確認過。開發環境（雲端）連不到這些網站，必須在 B 電腦上實作。

### 檢查結果（基準 commit 上）

| 檢查 | 結果 |
| --- | --- |
| `npm test` | 通過，5 組測試套件 |
| `npx tsc --noEmit` | 通過，0 錯誤 |

## 相關程式與文件

| 檔案 | 為什麼要看 |
| --- | --- |
| `src/index.ts` | 目前的工具註冊方式，改成統一工具 + 104 專屬工具 |
| `src/browser.ts` | 共用瀏覽器、`runExclusive` 排隊鎖、`fetchIn104`（頁內 fetch，避開 104 WAF 的 403） |
| `src/tools/search.ts` | 攔截搜尋 API 的寫法，其他平台可參考 |
| `src/tools/apply.ts` | 代填應徵流程，要修第 3、5、6、8 點 |
| `src/utils/applyAnalysis.ts` | 人數推估，要修第 2 點 |
| `src/login.ts` | 登入腳本，改成多平台版 |
| `src/__tests__/` | 測試寫法（純 tsx 腳本 + 自訂 assert，由 `runAllTests.ts` 執行） |
| `NOTICE` | 出處聲明，不要改 |
| `docs/STATUS.md` | 進度文件 |

## 參考寫法

建議的目錄結構（可調整，但改動要在 PR 說明）：

```
src/
  index.ts                 MCP 入口：統一工具 + 104 專屬工具
  core/
    types.ts               Platform 介面、JobSummary、JobDetail、SearchQuery、PrepareResult
    browser.ts             共用 persistent context；每個平台一個分頁；每個平台各自的排隊鎖；啟動用單一 promise 防止重複啟動
    pacing.ts              每個平台兩次導航之間的最短間隔（加隨機抖動）
    config.ts              讀 jobdeck.config.json 與環境變數：啟用哪些平台、間隔、profile 路徑
    registry.ts            平台清單、依網址找平台
  platforms/
    job104/                由 src/tools/* 與 src/utils/* 用 git mv 搬過來再改（保留歷史）
    cake/ yourator/ job1111/ linkedin/
    shared/apply.ts        共用的代填工具：開專用分頁、填 textarea、截圖
  cli/login.ts             `npm run login -- 104 cake`：依序開各平台登入頁，使用者登入後按 Enter
  cli/check-env.ts
```

Platform 介面草案：

```ts
interface Platform {
  id: '104' | 'cake' | 'yourator' | '1111' | 'linkedin';
  name: string;
  status: 'stable' | 'experimental';
  defaultEnabled: boolean;          // linkedin 為 false
  loginUrl: string;
  ownsUrl(url: string): boolean;
  checkSession(): Promise<SessionStatus>;
  search(q: SearchQuery): Promise<PlatformSearchResult>;   // 不支援的篩選條件回報在 ignoredFilters
  getDetails(url: string): Promise<JobDetail>;
  prepareApplication(args: PrepareArgs): Promise<PrepareResult>;
  getCoverLetters?(jobUrl: string): Promise<CoverLetterResult>;
}
```

統一工具：`jobs_list_platforms`、`jobs_check_session`、`jobs_search`（可指定多個平台）、`jobs_get_details`（依網址自動判斷平台）、`jobs_prepare_application`、`jobs_get_cover_letters`。104 專屬保留：應徵者分析、搜尋公司、公司詳情、收藏職缺、追蹤公司。另有 `jobdeck_reload_server`。

四個新平台在雲端只建骨架：`ownsUrl` 與搜尋網址組裝可先寫並標註「未驗證」；其餘方法丟出明確的「尚未實作」錯誤，不要寫猜測的選擇器假裝能用。

- 檔案搬移用 `git mv`，搬移與修改分開 commit，讓 diff 看得出改了什麼。
- 新測試照 `src/__tests__/search.test.ts` 的格式，並加進 `runAllTests.ts`。

## 必須遵守的規則

repo 尚無規則檔，以下是使用者在對話中定下的：

- **絕不替使用者按最後的送出／應徵鍵**，任何平台都一樣。代填完停在畫面上，交給人確認。
- **LinkedIn 預設關閉**，要在設定檔明確啟用；導航間隔要明顯比其他平台長。
- **出處**：保留 `NOTICE`；從原專案改來的檔案開頭加一行註解標明來源；不要沿用原專案 README 的文案、求職故事與「四道防線」等說法，文件要自己寫。
- **命名**：不要用 `104-job-hunter` 之類跟原專案相近的名字。
- **機密**：`.chrome-profile/`（等於所有平台的登入憑證）、`MY_PROFILE.md`、截圖目錄都必須在 `.gitignore`，不要 commit。
- **Commit**：Conventional Commits 格式（`feat:`、`fix:`、`refactor:`、`docs:`），一個 commit 一件事。
- **檢查**：push 前 `npm test` 與 `npx tsc --noEmit` 都要通過。
- 文件語言：繁體中文。

## 相關決定

- 一個 MCP server 涵蓋所有平台（使用者明確要求只開一個 server）。
- 維持本機 stdio + 有視窗的 Chrome，不搬到 Cloudflare：遠端無頭瀏覽器容易被 104 WAF 擋，而且代填後人看不到視窗、無法親手送出。
- 執行環境是 B 電腦（隔離用的另一台電腦），使用者不在主力電腦上執行。
- repo 先維持私人；使用者測試沒問題後才通知原作者，之後再公開並補 LICENSE。

## 遇到不確定的事

- 需要登入、帳號操作或任何機密時：停下來，請使用者在 B 電腦的瀏覽器上自己操作，不要要求使用者提供密碼。
- 某平台的應徵流程需要額外步驟（例如問卷、上傳檔案）而無法安全代填時：停在那一步交給使用者，在回傳結果寫清楚。
- 想推翻上面的決定時：先停下來問使用者。

## 完成後

- 開分支（例如 `feat/multi-platform`）發 PR，說明列出實際跑過的檢查與結果、在 B 電腦上實測了哪些工具。
- 更新 `docs/STATUS.md`：已完成、下一步（四個新平台的實作）。
- 在同一個 PR 刪除這份交接文件。
