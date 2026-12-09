# AGENTS.md

給在這個 repo 工作的 AI agent（Claude Code、Codex 等）與人類協作者的規則。

## 專案

jobdeck-tw：TypeScript + Playwright 的本機 MCP server（stdio），用同一組工具操作 104、Cake、Yourator、1111、LinkedIn。實際執行在使用者專用的電腦上（有視窗的 Chrome），不部署到雲端。

## 絕對規則

- **絕不替使用者按下最後的送出／應徵鍵**，任何平台都一樣。代填完停在畫面上交給人確認。代填流程裡的點擊一律用 `src/platforms/shared/apply.ts` 的 `safeClick`：按鈕文字像最後送出（送出、確認應徵、投遞履歷、Submit…）時它會拒絕點擊。
- 需要登入、帳號操作或機密時，請使用者在瀏覽器裡自己操作；不要要求使用者提供密碼，也不要填假值。
- 應徵流程有無法安全代填的步驟（問卷、上傳檔案等）時，停在那一步，在結果裡回傳 `needs_human` 並說明。
- 不要 commit：`.chrome-profile/`（等於所有平台的登入憑證）、`MY_PROFILE.md`、截圖目錄、`jobdeck.config.json`、`.inspect/`（`npm run inspect` 的輸出，可能含個人資料）。

## 平台

- **LinkedIn 預設關閉**，必須在設定檔明確啟用；導航間隔明顯比其他平台長（下限 10 秒，見 `src/core/config.ts`）。
- 開發新平台時先用 `npm run inspect -- <網址>` 看網站實際的資料結構；不要靠猜。
- 尚未在真實網站驗證的平台只建骨架：`ownsUrl` 與搜尋網址可以先寫並標註「未驗證」，其他方法丟出 `NotImplementedError`。不要寫猜測的選擇器假裝能用。
- 新平台實作照 `src/core/types.ts` 的 `Platform` 介面，放在 `src/platforms/<id>/`，並加進 `src/core/registry.ts`。
- 不支援的搜尋條件要列在 `ignoredFilters`，不要靜默忽略。

## 出處

- `NOTICE` 不要改。
- 不要改寫或壓縮 `2e90773`（原樣匯入原專案的 commit），它用來證明哪些是原作者的程式碼。
- 從原專案改來的檔案，開頭保留一行註解標明來源。
- 文件自己寫，不沿用原專案 README 的文案與說法；名稱不要用跟原專案相近的（例如 `104-job-hunter`）。

## 程式結構

```
src/
  index.ts              MCP 入口：共用工具（jobs_*）＋ 104 專屬工具（job104_*）
  core/                 平台介面、設定、導航間隔、瀏覽器（每平台一個分頁與排隊鎖）、平台清單
  platforms/<id>/       各平台實作
  platforms/shared/     共用工具：pageData（讀頁面內嵌 JSON）、jobPosting（schema.org JobPosting → 職缺詳情）、
                        text（HTML 轉文字、薪資格式）、apply（safeClick、ApplyFlow、截圖）、filters、skeleton
  cli/                  login、check-env、inspect（看網站實際資料結構）
  __tests__/            測試（純 tsx 腳本，由 runAllTests.ts 依序執行）
```

## 流程

- 不直接 push 到 `main`；開分支、發 PR，由使用者合併。
- push 前必須通過：`npm test` 與 `npx tsc --noEmit`。
- 新測試照 `src/__tests__/search.test.ts` 的格式，並加進 `src/__tests__/runAllTests.ts`。
- Commit 用 Conventional Commits（`feat:`、`fix:`、`refactor:`、`docs:`、`chore:`），一個 commit 一件事。檔案搬移用 `git mv`，搬移與修改分開 commit。
- PR 說明寫出實際跑過的檢查與結果；有在實機測過的工具也要列出。
- 進度記在 `docs/STATUS.md`，完成工作時一併更新。
- 文件語言：繁體中文。
