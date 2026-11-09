# jobdeck-tw 進度

> 最後更新：2026-11-09

jobdeck-tw 是一個 MCP server，讓 Claude 透過同一個入口操作台灣的求職平台（104、Cake、Yourator、1111、LinkedIn）：搜尋職缺、讀 JD、代填應徵表單（最後送出一律由人按）。104 模組改寫自 [YuJunWang/104-job-hunter-mcp](https://github.com/YuJunWang/104-job-hunter-mcp)（ISC，出處見 `NOTICE`）。

## 已完成

- `main` @ `25afb3c`：原樣匯入原專案 `src/`、`tsconfig.json`、`package.json`、lockfile、`.gitignore`，加上 `NOTICE`。`npm test`（5 組）與 `npx tsc --noEmit` 皆通過。

## 進行中

無。

## 下一步

1. 建立多平台架構與統一工具，104 模組改寫成平台介面並修正已知問題（見 `docs/handoff.md`）。
2. Cake、Yourator、1111、LinkedIn 模組：在使用者的 B 電腦上對真實網站實作與測試。
3. 自己的 README、AGENTS.md（不沿用原專案文案）。
4. 確認沒問題後通知原作者；考慮把 bug 修正回饋成 PR 給原專案。
5. 公開 repo 前補 LICENSE。

## 已知問題（承襲自原專案，尚未修）

- 「Hit-in-the-loop」應為 Human-in-the-loop。
- 應徵人數「精準反推」實際上多解：若 n 符合所有百分比，2n、3n… 也一定符合，原程式取最小值當確切人數。
- 已應徵的 DOM 判斷 `div:has-text("已應徵")`、`[class*="applied"]` 過寬，可能誤判。
- 啟動前無條件刪除 Chrome `SingletonLock`，profile 使用中時有損毀風險。
- `dry_run` 與一般模式唯一差別是截圖，名稱誤導。
- `job104_reload_server` 回傳訊息寫死 Antigravity。
