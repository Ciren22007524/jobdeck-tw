import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { searchJobs, SearchArgsSchema } from "./platforms/job104/tools/search";
import { getJobDetails, DetailsArgsSchema } from "./platforms/job104/tools/details";
import { prepareApplication, ApplyArgsSchema } from "./platforms/job104/tools/apply";
import { checkSession, SessionArgsSchema } from "./platforms/job104/tools/session";
import { searchCompanies, SearchCompanyArgsSchema, getCompanyDetail, CompanyDetailArgsSchema } from "./platforms/job104/tools/company";
import { saveJob, SaveJobArgsSchema, saveCompany, SaveCompanyArgsSchema } from "./platforms/job104/tools/save";
import { getCoverLetters, LettersArgsSchema } from "./platforms/job104/tools/letters";
import { getApplyAnalysis, ApplyAnalysisArgsSchema } from "./platforms/job104/tools/applyAnalysis";
import { closeBrowser, runExclusive } from "./core/browser";

// 建立 MCP 伺服器實例
const server = new McpServer({
    name: "104-job-hunter",
    version: "1.2.0",
});

// 註冊搜尋工具
server.tool(
    "job104_search",
    "搜尋 104 人力銀行的職缺，支援薪資下限、排除面議/廣告職缺、遠端型態、全兼職與最新排序",
    SearchArgsSchema.shape,
    async (args) => {
        const result = await runExclusive("104", () => searchJobs(args as any));
        return {
            content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
        };
    }
);

// 註冊讀取職缺細節工具
server.tool(
    "job104_get_details",
    "取得單一職缺的詳細內容與條件要求",
    DetailsArgsSchema.shape,
    async (args) => {
        const result = await runExclusive("104", () => getJobDetails(args as any));
        return {
            content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
        };
    }
);

// 註冊應徵者競爭分析工具
server.tool(
    "job104_get_apply_analysis",
    "取得單一 104 職缺的應徵者分析：學歷、年資、年齡、語言、科系、技能與證照分布，並由百分比推估應徵人數。人數常有多個可能值：totalBasis 為 exact 時 total 才是確切人數；ambiguous 時只提供 totalMin（最小可能人數）與候選清單，各項 count 是下限。",
    ApplyAnalysisArgsSchema.shape,
    async (args) => {
        const result = await runExclusive("104", () => getApplyAnalysis(args as any));
        return {
            content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
        };
    }
);

// 註冊讀取自我推薦信範本工具
server.tool(
    "job104_get_cover_letters",
    "讀取您 104 帳號中儲存的所有自我推薦信（Cover Letter）範本，包含範本名稱、內文與是否為預設。",
    LettersArgsSchema.shape,
    async (args) => {
        const result = await runExclusive("104", () => getCoverLetters(args as any));
        return {
            content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
        };
    }
);

// 註冊準備投遞履歷工具
server.tool(
    "job104_prepare_application",
    "開啟應徵視窗並填入資訊，支援選擇特定推薦信範本或覆蓋填入客製化推薦信。此工具僅作輔助，需人類最後確認送出。",
    ApplyArgsSchema.shape,
    async (args) => {
        const result = await runExclusive("104", () => prepareApplication(args as any));
        return {
            content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
        };
    }
);

// 註冊 Session 健康檢查工具
server.tool(
    "job104_check_session",
    "檢查 104 人力銀行的登入狀態。在開始求職流程前，可呼叫此工具確認 Cookie 是否仍有效，避免在最後投遞時才發現未登入。",
    SessionArgsSchema.shape,
    async (args) => {
        const result = await runExclusive("104", () => checkSession(args as any));
        return {
            content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
        };
    }
);

// 註冊搜尋公司工具
server.tool(
    "job104_search_companies",
    "搜尋 104 人力銀行上的公司資訊，可根據公司名稱關鍵字搜尋，回傳包含產業別、地點、現有職缺數量等資訊。",
    SearchCompanyArgsSchema.shape,
    async (args) => {
        const result = await runExclusive("104", () => searchCompanies(args as any));
        return {
            content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
        };
    }
);

// 註冊取得公司詳細資訊工具
server.tool(
    "job104_get_company_detail",
    "取得單一公司的詳細內容（簡介、福利、聯絡人）與開放職缺列表，支援以 keyword 在該公司所有職缺 JD 內文中全文比對關鍵字。",
    CompanyDetailArgsSchema.shape,
    async (args) => {
        const result = await runExclusive("104", () => getCompanyDetail(args as any));
        return {
            content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
        };
    }
);

// 註冊收藏職缺工具
server.tool(
    "job104_save_job",
    "將指定的職缺代碼加入您 104 帳號的「我的收藏」中。此工具會直接執行寫入操作，需先確認已登入。",
    SaveJobArgsSchema.shape,
    async (args) => {
        const result = await runExclusive("104", () => saveJob(args as any));
        return {
            content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
        };
    }
);

// 註冊追蹤公司工具
server.tool(
    "job104_save_company",
    "將指定的公司代碼加入您 104 帳號的追蹤名單中。此工具會直接執行寫入操作，需先確認已登入。",
    SaveCompanyArgsSchema.shape,
    async (args) => {
        const result = await runExclusive("104", () => saveCompany(args as any));
        return {
            content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
        };
    }
);

// 註冊優雅重啟工具（供開發或更新時熱重載）
server.tool(
    "job104_reload_server",
    "優雅重新啟動 MCP 伺服器以載入新編譯的代碼，不中斷 stdio 管道。",
    {},
    async () => {
        setTimeout(async () => {
            try {
                await closeBrowser();
            } catch {}
            process.exit(0);
        }, 100);
        return {
            content: [{ type: "text", text: "伺服器即將結束（exit code 0）。多數 MCP client 會在下一次呼叫時重新啟動 server 並載入新編譯的程式；若沒有自動重啟，請在 client 端手動重新連線。" }]
        };
    }
);

// 啟動 StdIO 傳輸層
async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error("104 Job Hunter MCP Server is running on stdio");
}

main().catch(error => {
    console.error("Server error:", error);
    process.exit(1);
});
