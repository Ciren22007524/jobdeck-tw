# jobdeck-tw

[![CI](https://github.com/Ciren22007524/jobdeck-tw/actions/workflows/ci.yml/badge.svg)](https://github.com/Ciren22007524/jobdeck-tw/actions/workflows/ci.yml)

在自己電腦上執行的 MCP server，讓 Claude 用同一組工具操作台灣的求職平台：搜尋職缺、讀職缺內容、在應徵視窗代填推薦信。

**最後的送出鍵一律由你自己按。** 代填完成後，應徵視窗會留在專用分頁裡，你確認內容後再親手送出。

> 104 模組改寫自 [YuJunWang/104-job-hunter-mcp](https://github.com/YuJunWang/104-job-hunter-mcp)（ISC），本專案在其上加了多平台架構；詳見文末「[出處與授權](#出處與授權)」。

## 平台支援

| 平台         | 狀態 | 說明                                        |
| ------------ | ---- | ------------------------------------------- |
| 104 人力銀行 | 可用 | 搜尋、詳情、代填應徵、推薦信範本、104 專屬工具 |
| Cake         | 部分可用 | 搜尋（關鍵字、頁數；地點用職缺地點在本頁過濾）、職缺詳情、登入檢查；代填應徵尚未實作 |
| Yourator     | 部分可用 | 搜尋（關鍵字、頁數、地點、最新排序、遠端）、職缺詳情、登入檢查；代填應徵尚未實作 |
| 1111         | 部分可用 | 搜尋（關鍵字、頁數、地點、排除置頂）、職缺詳情、登入檢查；代填應徵尚未實作 |
| LinkedIn     | 骨架 | 網址判斷已完成，其他功能尚未實作；**預設關閉**，需在設定檔明確啟用 |

骨架平台被呼叫時會回報「尚未實作」，不會用猜測的方式假裝能用。

## 需求

- Node.js 20 以上
- Google Chrome（使用本機安裝的正式版）
- Git

## 安裝

```bash
git clone https://github.com/Ciren22007524/jobdeck-tw.git
```

```bash
cd jobdeck-tw && npm install && npm run build
```

```bash
npm run check
```

`npm run check` 會檢查 Node、Chrome、編譯結果、登入狀態與啟用的平台。

## 登入

各平台的登入狀態都保存在專案目錄的 `.chrome-profile/`（已在 `.gitignore`）。建議第一次使用前先把所有平台都登入：「是否已應徵」與代填應徵需要登入，登入過的瀏覽器也比較少遇到網站的機器人驗證。

jobdeck 接上 Claude 之後，最簡單的方式是請 Claude 執行 `jobs_open_login`：它會在 jobdeck 的 Chrome 為每個平台開一個登入分頁，你在瀏覽器裡自己登入，完成後再用 `jobs_check_session` 確認。

也可以在終端機登入（這時 Claude 裡的 jobdeck 不能同時開著，兩者會用到同一個 Chrome profile）：

```bash
npm run login
```

不帶參數會依序登入所有已啟用的平台；也可以指定平台，例如 `npm run login -- 104 cake`。程式會開啟登入頁，你在瀏覽器裡自己輸入帳號密碼，完成後回到終端機按 Enter。程式不會讀取或保存你的密碼。

> `.chrome-profile/` 等於你所有平台的登入憑證，請不要分享或 commit。
>
> 網站有時會跳出「確認你是人類」的驗證（Cloudflare 等）。jobdeck 回報「頁面沒有載入完成（可能停在驗證頁）」時，到 jobdeck 的 Chrome 視窗完成驗證後再試一次。

## 接上 Claude

在 MCP client 的設定加入（路徑換成你的實際位置）：

```json
{
  "mcpServers": {
    "jobdeck": {
      "command": "node",
      "args": ["/絕對路徑/jobdeck-tw/build/index.js"]
    }
  }
}
```

使用 Claude Code 時也可以執行：

```bash
claude mcp add jobdeck -- node /絕對路徑/jobdeck-tw/build/index.js
```

## 工具

### 共用工具

| 工具                       | 作用                                                         |
| -------------------------- | ------------------------------------------------------------ |
| `jobs_list_platforms`      | 列出平台、是否啟用、實作狀態                                   |
| `jobs_check_session`       | 檢查各平台登入狀態                                             |
| `jobs_open_login`          | 在 jobdeck 的 Chrome 開啟各平台登入頁，讓你自己登入              |
| `jobdeck_open_dashboard`   | 在 jobdeck 的 Chrome 開啟管理頁：各平台啟用與登入狀態、已實作功能、登入與網站連結 |
| `jobdeck_get_activity`     | 讀取執行紀錄與「代填完成、等你送出」的清單（存在本機，跨對話保留） |
| `jobdeck_resolve_pending`  | 把已送出或不應徵的代填從待送出清單移除 |
| `jobs_search`              | 在一個或多個平台搜尋；不支援的篩選條件會列在 `ignoredFilters`   |
| `jobs_get_details`         | 讀取職缺內容，依網址自動判斷平台                               |
| `jobs_prepare_application` | 在專用分頁開啟應徵視窗並代填，**不會送出**；可選擇截圖         |
| `jobs_get_cover_letters`   | 讀取帳號裡的推薦信範本（目前支援 104）                         |

### 104 專屬工具

| 工具                        | 作用                                         |
| --------------------------- | -------------------------------------------- |
| `job104_get_apply_analysis` | 應徵者分布（學歷、年資、技能…）與人數推估     |
| `job104_search_companies`   | 搜尋公司                                     |
| `job104_get_company_detail` | 公司資訊與開放職缺，可在職缺內文中比對關鍵字   |
| `job104_save_job`           | 收藏職缺（會寫入帳號）                        |
| `job104_save_company`       | 追蹤公司（會寫入帳號）                        |

另有 `jobdeck_reload_server`：結束 server 讓 client 重新啟動，用在更新程式之後。

**關於應徵人數**：104 只公開各項目的百分比，人數是從百分比反推的。若 n 人符合所有百分比，2n、3n 人通常也符合，所以結果常有多個可能值。`totalBasis` 為 `exact` 時 `total` 才是確切人數；為 `ambiguous` 時只會給 `totalMin`（最小可能人數）與候選清單，各項 `count` 是下限。

## 設定

複製範本後修改：

```bash
cp jobdeck.config.example.json jobdeck.config.json
```

| 欄位                           | 說明                                             |
| ------------------------------ | ------------------------------------------------ |
| `profileDir`                   | Chrome profile 路徑，預設 `.chrome-profile`        |
| `screenshotDir`                | 代填截圖存放位置，預設 `.screenshots`              |
| `platforms.<id>.enabled`       | 是否啟用該平台                                     |
| `platforms.<id>.minIntervalMs` | 同一平台兩次導航之間的最短間隔（另加 0–30% 隨機）   |

LinkedIn 的間隔不能低於 10 秒。環境變數會覆蓋設定檔：

| 環境變數              | 說明                                                   |
| --------------------- | ------------------------------------------------------ |
| `JOBDECK_PLATFORMS`   | 只啟用列出的平台，例如 `104,cake`                        |
| `JOBDECK_PROFILE_DIR` | Chrome profile 路徑（舊名 `CHROME_USER_DATA_DIR` 仍可用） |
| `JOBDECK_CONFIG`      | 改用其他位置的設定檔                                     |

## 運作方式

- 所有平台共用一個 Chrome 視窗與 profile；每個平台有自己的分頁與排隊鎖，不同平台可以同時操作。
- 分頁數量固定：每個平台一個自動操作的分頁，加上最多一個「待處理」分頁（登入、代填應徵，自動操作不會碰它）；同一平台下次登入或代填時重用，前一個畫面會被取代。管理頁只有一個。分頁標題前面會加上平台名稱，例如「【104】」「【104・待處理】」。
- 執行紀錄與待送出清單存在 `.jobdeck/`（已在 `.gitignore`），Claude 用 `jobdeck_get_activity` 讀取。
- 104 的 API 請求在頁面內發送（帶著真實瀏覽器的特徵），直接用程式發請求會被 104 擋下。
- 啟動前若 Chrome profile 正被其他程序使用，會直接回報錯誤，不會強制解鎖。

## 開發

```bash
npm test
```

```bash
npx tsc --noEmit
```

開發新平台時，用這個指令看網站實際的資料結構（會用你的 Chrome 登入狀態開啟頁面，記錄 JSON 回應與頁面內嵌資料，存到 `.inspect/`）：

```bash
npm run inspect -- https://www.example.com/jobs/123
```

`.inspect/` 裡的檔案可能含你的個人資料，已在 `.gitignore`，不要 commit 或分享。

協作規則見 [`AGENTS.md`](AGENTS.md)，進度見 [`docs/STATUS.md`](docs/STATUS.md)。

## 出處與授權

- **改寫自原專案**：104 模組（搜尋、職缺與公司詳情、應徵者分析、代填應徵、登入）改寫自 [YuJunWang/104-job-hunter-mcp](https://github.com/YuJunWang/104-job-hunter-mcp) 的 commit `97af91c`（ISC）。本 repo 的第一個 commit 原封不動匯入原始碼，之後每一處修改都留在 git 歷史裡；改寫過的檔案開頭都註明了來源，詳見 [`NOTICE`](NOTICE)。
- **本專案新增**：多平台架構（Platform 介面、平台 registry、各平台獨立分頁與排隊鎖、導航節流設定）、統一的 `jobs_*` 工具、多平台登入與環境檢查、Cake、Yourator、1111 的搜尋與職缺詳情、LinkedIn 的骨架（尚未實作）、`npm run inspect` 開發工具、應徵人數推估改為回報多個可能值，以及多項 104 流程修正與測試。
- **授權**：本專案以 ISC 授權釋出，見 [`LICENSE`](LICENSE)。原專案的授權與公開方式已經原作者在 [YuJunWang/104-job-hunter-mcp#1](https://github.com/YuJunWang/104-job-hunter-mcp/issues/1) 確認。
- **使用範圍**：僅供個人求職使用，請遵守各平台的使用條款。工具不會替你按下送出。
