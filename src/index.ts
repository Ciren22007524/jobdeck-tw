// 改寫自 YuJunWang/104-job-hunter-mcp@97af91c 的 src/index.ts（ISC，見 NOTICE）
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { closeBrowser, getDashboardPage, getWorkPage, navigate, runExclusive } from "./core/browser";
import { getConfig } from "./core/config";
import { ALL_PLATFORMS, enabledPlatforms, findPlatformByUrl, getPlatform, isEnabled } from "./core/registry";
import { NotImplementedError, PLATFORM_IDS, Platform, PlatformId } from "./core/types";
import { startDashboard } from "./dashboard/server";
import { addPending, listPending, logActivity, readActivity, resolvePending } from "./core/activity";
import { getApplyAnalysis, ApplyAnalysisArgsSchema } from "./platforms/job104/tools/applyAnalysis";
import { searchCompanies, SearchCompanyArgsSchema, getCompanyDetail, CompanyDetailArgsSchema } from "./platforms/job104/tools/company";
import { saveJob, SaveJobArgsSchema, saveCompany, SaveCompanyArgsSchema } from "./platforms/job104/tools/save";

const VERSION = "0.1.0";

const server = new McpServer({ name: "jobdeck-tw", version: VERSION });

function ok(result: unknown) {
    return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }] };
}

function fail(message: string) {
    return { content: [{ type: "text" as const, text: JSON.stringify({ error: message }, null, 2) }], isError: true };
}

function errorMessage(e: unknown): string {
    return e instanceof Error ? e.message : String(e);
}

/** 依網址找平台，並確認已啟用 */
function platformForUrl(url: string): Platform | string {
    const p = findPlatformByUrl(url);
    if (!p) return `無法辨識這個網址屬於哪個平台：${url}。支援：${ALL_PLATFORMS.map(p => p.name).join('、')}`;
    if (!isEnabled(p.id)) return `${p.name} 目前未啟用。請在 jobdeck.config.json 的 platforms.${p.id}.enabled 設為 true（或設定 JOBDECK_PLATFORMS）。`;
    return p;
}

/** 選出要操作的平台：沒指定就用所有已啟用的平台 */
function selectPlatforms(ids: PlatformId[] | undefined): { selected: Platform[]; disabled: PlatformId[] } {
    if (!ids || ids.length === 0) return { selected: enabledPlatforms(), disabled: [] };
    const unique = Array.from(new Set(ids));
    return {
        selected: unique.filter(isEnabled).map(getPlatform),
        disabled: unique.filter(id => !isEnabled(id)),
    };
}

/**
 * 在多個平台上並行執行同一件事（各平台有自己的分頁與排隊鎖）。
 * 尚未實作的平台另外列出，不當成錯誤。
 */
async function fanOut<T>(platforms: Platform[], fn: (p: Platform) => Promise<T>) {
    const settled = await Promise.allSettled(platforms.map(p => runExclusive(p.id, () => fn(p))));
    const results: T[] = [];
    const errors: Array<{ platform: PlatformId; error: string }> = [];
    const notImplemented: Array<{ platform: PlatformId; message: string }> = [];
    settled.forEach((s, i) => {
        const platform = platforms[i].id;
        if (s.status === 'fulfilled') results.push(s.value);
        else if (s.reason instanceof NotImplementedError) notImplemented.push({ platform, message: s.reason.message });
        else errors.push({ platform, error: errorMessage(s.reason) });
    });
    return { results, errors, notImplemented };
}

const PlatformsArg = z.array(z.enum(PLATFORM_IDS)).optional()
    .describe(`要使用的平台（${PLATFORM_IDS.join('、')}）。不指定時使用所有已啟用的平台。`);

// ───────────── 統一工具 ─────────────

server.tool(
    "jobs_list_platforms",
    "列出 jobdeck 支援的求職平台、是否已啟用、實作狀態（stable / experimental）與登入網址。",
    {},
    async () => {
        const cfg = getConfig();
        return ok({
            platforms: ALL_PLATFORMS.map(p => ({
                id: p.id,
                name: p.name,
                status: p.status,
                enabled: cfg.platforms[p.id].enabled,
                minIntervalMs: cfg.platforms[p.id].minIntervalMs,
                loginUrl: p.loginUrl,
                coverLetters: typeof p.getCoverLetters === 'function',
            })),
            ...(cfg.warnings.length ? { configWarnings: cfg.warnings } : {}),
        });
    }
);

server.tool(
    "jobs_check_session",
    "檢查各平台的登入狀態。開始求職流程前先確認，避免代填應徵時才發現未登入。",
    { platforms: PlatformsArg },
    async ({ platforms }) => {
        const { selected, disabled } = selectPlatforms(platforms);
        const { results, errors, notImplemented } = await fanOut(selected, p => p.checkSession());
        logActivity({
            tool: 'jobs_check_session',
            platforms: selected.map(p => p.id),
            ok: errors.length === 0,
            summary: [
                ...results.map(r => `${r.platform}:${r.loggedIn === true ? '已登入' : r.loggedIn === false ? '未登入' : '無法判斷'}`),
                ...errors.map(e => `${e.platform}:錯誤 ${e.error}`),
            ].join('、'),
        });
        return ok({
            sessions: results,
            ...(errors.length ? { errors } : {}),
            ...(notImplemented.length ? { notImplemented } : {}),
            ...(disabled.length ? { disabled } : {}),
        });
    }
);

server.tool(
    "jobs_open_login",
    "在 jobdeck 的 Chrome 為每個平台開一個登入頁分頁，讓使用者自己在瀏覽器裡登入（帳號密碼只在瀏覽器輸入，程式不會讀取）。"
        + "不用另外開終端機執行 npm run login，也不會和執行中的 jobdeck 搶 Chrome。登入完成後用 jobs_check_session 確認。",
    { platforms: PlatformsArg },
    async ({ platforms }) => {
        const { selected, disabled } = selectPlatforms(platforms);
        if (selected.length === 0) return fail(`沒有可用的平台${disabled.length ? `（未啟用：${disabled.join('、')}）` : ''}。`);
        const opened: Array<{ platform: PlatformId; loginUrl: string }> = [];
        const errors: Array<{ platform: PlatformId; error: string }> = [];
        for (const p of selected) {
            try {
                // 開在平台的人工分頁，之後自動操作的導航不會把登入頁蓋掉
                const page = await getWorkPage(p.id);
                await navigate(p.id, page, p.loginUrl);
                await page.bringToFront().catch(() => {});
                opened.push({ platform: p.id, loginUrl: p.loginUrl });
            } catch (e) {
                errors.push({ platform: p.id, error: errorMessage(e) });
            }
        }
        logActivity({ tool: 'jobs_open_login', platforms: selected.map(p => p.id), ok: errors.length === 0, summary: `開啟登入頁：${opened.map(o => o.platform).join('、')}` });
        return ok({
            opened,
            message: '已在 jobdeck 的 Chrome 開啟登入頁。請在各分頁自己登入（遇到「確認你是人類」的驗證也請自己勾選），完成後再用 jobs_check_session 確認。',
            ...(errors.length ? { errors } : {}),
            ...(disabled.length ? { disabled } : {}),
        });
    }
);

server.tool(
    "jobdeck_open_dashboard",
    "在 jobdeck 的 Chrome 開啟管理頁：列出各平台是否啟用、登入狀態、已實作的功能，並有直接前往各平台登入頁與網站的按鈕。",
    {},
    async () => {
        try {
            const url = await startDashboard(VERSION);
            const page = await getDashboardPage();
            await page.goto(url, { waitUntil: 'domcontentloaded' });
            await page.bringToFront().catch(() => {});
            return ok({ url, message: '已在 jobdeck 的 Chrome 開啟管理頁。頁面會自動檢查各平台的登入狀態，需要幾秒到幾十秒。' });
        } catch (e) {
            return fail(`無法開啟管理頁：${errorMessage(e)}`);
        }
    }
);

server.tool(
    "jobs_search",
    "在一個或多個求職平台搜尋職缺。各平台不支援的篩選條件會列在該平台結果的 ignoredFilters；尚未實作的平台列在 notImplemented。",
    {
        platforms: PlatformsArg,
        keyword: z.string().min(1).describe("職缺關鍵字，例如 '前端工程師' 或 'Node.js'"),
        location: z.string().optional().describe("工作地點，例如 '台北市' 或 '台北、新北'"),
        page: z.number().int().positive().optional().describe("頁數，預設 1"),
        salaryMin: z.number().positive().optional().describe("月薪下限（新台幣）"),
        excludeNegotiable: z.boolean().optional().describe("排除薪資面議的職缺"),
        excludeAds: z.boolean().optional().describe("排除付費廣告／置頂職缺"),
        remote: z.enum(['full', 'partial', 'any']).optional().describe("遠端：full 完全遠端、partial 部分遠端、any 皆可"),
        jobType: z.enum(['fulltime', 'parttime']).optional().describe("全職 fulltime / 兼職 parttime"),
        sort: z.enum(['relevance', 'newest', 'salary']).optional().describe("排序：relevance 相關度（預設）、newest 最新、salary 薪資高到低"),
    },
    async ({ platforms, ...query }) => {
        const { selected, disabled } = selectPlatforms(platforms);
        if (selected.length === 0) return fail(`沒有可用的平台${disabled.length ? `（未啟用：${disabled.join('、')}）` : ''}。`);
        const { results, errors, notImplemented } = await fanOut(selected, p => p.search(query));
        logActivity({
            tool: 'jobs_search',
            platforms: selected.map(p => p.id),
            ok: errors.length === 0,
            summary: [
                `「${query.keyword}」${query.location ? `（${query.location}）` : ''}`,
                ...results.map(r => `${r.platform}:${r.results.length} 筆${r.total !== null ? `／共 ${r.total}` : ''}`),
                ...errors.map(e => `${e.platform}:錯誤 ${e.error}`),
            ].join(' '),
        });
        return ok({
            keyword: query.keyword,
            results,
            ...(errors.length ? { errors } : {}),
            ...(notImplemented.length ? { notImplemented } : {}),
            ...(disabled.length ? { disabled } : {}),
        });
    }
);

server.tool(
    "jobs_get_details",
    "取得單一職缺的詳細內容（工作內容、條件、薪資、地點、是否已應徵）。依網址自動判斷平台。",
    { job_url: z.string().url().describe("職缺頁面網址") },
    async ({ job_url }) => {
        const p = platformForUrl(job_url);
        if (typeof p === 'string') return fail(p);
        try {
            const detail = await runExclusive(p.id, () => p.getDetails(job_url));
            logActivity({ tool: 'jobs_get_details', platforms: [p.id], ok: true, summary: `${detail.title}｜${detail.company}｜${job_url}` });
            return ok(detail);
        } catch (e) {
            logActivity({ tool: 'jobs_get_details', platforms: [p.id], ok: false, summary: `${job_url}：${errorMessage(e)}` });
            return fail(errorMessage(e));
        }
    }
);

server.tool(
    "jobs_prepare_application",
    "在專用分頁開啟職缺的應徵視窗並代填推薦信。絕不會按下最後的送出鍵：完成後畫面停在應徵視窗，由人確認內容後親手送出。依網址自動判斷平台。",
    {
        job_url: z.string().url().describe("職缺頁面網址"),
        template_title: z.string().optional().describe("選用平台帳號中已儲存的推薦信範本名稱（104 支援）"),
        cover_letter_text: z.string().optional().describe("要填入的推薦信內容；提供時會覆蓋範本文字"),
        screenshot: z.boolean().optional().describe("代填完成後截圖存檔並回傳路徑。預設 false"),
    },
    async ({ job_url, template_title, cover_letter_text, screenshot }) => {
        const p = platformForUrl(job_url);
        if (typeof p === 'string') return fail(p);
        try {
            const result = await runExclusive(p.id, () => p.prepareApplication({
                jobUrl: job_url,
                templateTitle: template_title,
                coverLetterText: cover_letter_text,
                screenshot,
            }));
            let replacedNote: string | undefined;
            if (result.status === 'ready') {
                const title = typeof result.details?.title === 'string' ? result.details.title : undefined;
                const { replaced } = addPending({ platform: p.id, jobUrl: job_url, ...(title ? { title } : {}) });
                if (replaced.length) {
                    replacedNote = `${p.name} 的代填分頁原本停在 ${replaced.map(r => r.title || r.jobUrl).join('、')}（尚未標記送出），已被這次代填取代。`;
                }
            }
            logActivity({
                tool: 'jobs_prepare_application',
                platforms: [p.id],
                ok: result.status !== 'error',
                summary: `${result.status}｜${job_url}${result.failedStep ? `｜停在 ${result.failedStep}` : ''}`,
            });
            const out = replacedNote ? { ...result, warnings: [...(result.warnings ?? []), replacedNote] } : result;
            return result.status === 'error' ? { ...ok(out), isError: true } : ok(out);
        } catch (e) {
            logActivity({ tool: 'jobs_prepare_application', platforms: [p.id], ok: false, summary: `${job_url}：${errorMessage(e)}` });
            return fail(errorMessage(e));
        }
    }
);

server.tool(
    "jobs_get_cover_letters",
    "讀取平台帳號中儲存的推薦信範本（名稱、內容、是否預設）。需要提供該平台任一有效職缺網址，用來開啟應徵視窗讀取範本。目前支援 104。",
    { job_url: z.string().url().describe("該平台任一有效職缺網址") },
    async ({ job_url }) => {
        const p = platformForUrl(job_url);
        if (typeof p === 'string') return fail(p);
        const getLetters = p.getCoverLetters?.bind(p);
        if (!getLetters) return fail(`${p.name} 不支援讀取推薦信範本。`);
        try {
            return ok(await runExclusive(p.id, () => getLetters(job_url)));
        } catch (e) {
            return fail(errorMessage(e));
        }
    }
);

// ───────────── 104 專屬工具 ─────────────

function job104Tool<T extends z.ZodObject<z.ZodRawShape>>(
    name: string,
    description: string,
    schema: T,
    fn: (args: z.output<T>) => Promise<unknown>
) {
    // 以 schema.parse 取得套用預設值後的參數
    server.tool(name, description, schema.shape as z.ZodRawShape, async (raw: unknown) => {
        if (!isEnabled('104')) return fail('104 目前未啟用。');
        try {
            const args = schema.parse(raw);
            const result = await runExclusive('104', () => fn(args));
            logActivity({ tool: name, platforms: ['104'], ok: true, summary: JSON.stringify(raw).slice(0, 200) });
            return ok(result);
        } catch (e) {
            logActivity({ tool: name, platforms: ['104'], ok: false, summary: errorMessage(e) });
            return fail(errorMessage(e));
        }
    });
}

job104Tool(
    "job104_get_apply_analysis",
    "取得單一 104 職缺的應徵者分析：學歷、年資、年齡、語言、科系、技能與證照分布，並由百分比推估應徵人數。人數常有多個可能值：totalBasis 為 exact 時 total 才是確切人數；ambiguous 時只提供 totalMin（最小可能人數）與候選清單，各項 count 是下限。",
    ApplyAnalysisArgsSchema,
    args => getApplyAnalysis(args)
);

job104Tool(
    "job104_search_companies",
    "以公司名稱關鍵字搜尋 104 上的公司，回傳產業、地點、員工數、資本額與開放職缺數。",
    SearchCompanyArgsSchema,
    args => searchCompanies(args)
);

job104Tool(
    "job104_get_company_detail",
    "取得 104 公司的簡介、福利、聯絡人與開放職缺；可用 keyword 在該公司所有職缺的職稱與內文中比對。",
    CompanyDetailArgsSchema,
    args => getCompanyDetail(args)
);

job104Tool(
    "job104_save_job",
    "把職缺加入 104 帳號的「我的收藏」。會直接寫入帳號，需已登入。",
    SaveJobArgsSchema,
    args => saveJob(args)
);

job104Tool(
    "job104_save_company",
    "把公司加入 104 帳號的追蹤名單。會直接寫入帳號，需已登入。",
    SaveCompanyArgsSchema,
    args => saveCompany(args)
);

// ───────────── 執行紀錄 ─────────────

server.tool(
    "jobdeck_get_activity",
    "讀取 jobdeck 的執行紀錄與「代填完成、等你送出」的應徵清單（存在本機，跨對話保留）。"
        + "用來回答「上次做了什麼」「哪些代填還沒送出」「哪個平台出錯」。",
    { limit: z.number().int().positive().max(200).optional().describe("最近幾筆執行紀錄，預設 30") },
    async ({ limit }) => ok({ pending: listPending(), recent: readActivity(limit ?? 30) })
);

server.tool(
    "jobdeck_resolve_pending",
    "把一筆待送出的代填應徵從清單移除（使用者已經送出或決定不應徵時）。",
    {
        job_url: z.string().url().describe("職缺網址（與代填時相同）"),
        outcome: z.enum(['submitted', 'dropped']).describe("submitted 已送出、dropped 不應徵了"),
    },
    async ({ job_url, outcome }) => {
        const found = resolvePending(job_url);
        if (!found) return fail(`待送出清單裡沒有這個職缺：${job_url}`);
        logActivity({ tool: 'jobdeck_resolve_pending', ok: true, summary: `${outcome === 'submitted' ? '已送出' : '不應徵'}｜${job_url}` });
        return ok({ resolved: job_url, outcome, pending: listPending() });
    }
);

// ───────────── 維護 ─────────────

server.tool(
    "jobdeck_reload_server",
    "結束目前的 MCP server 程序，讓 client 重新啟動並載入新編譯的程式（開發或更新後使用）。",
    {},
    async () => {
        setTimeout(async () => {
            try {
                await closeBrowser();
            } catch {}
            process.exit(0);
        }, 100);
        return ok({ message: "伺服器即將結束（exit code 0）。多數 MCP client 會在下一次呼叫時重新啟動 server 並載入新編譯的程式；若沒有自動重啟，請在 client 端手動重新連線。" });
    }
);

/**
 * client 斷線（stdin 結束）或收到結束訊號時，關掉 Chrome 再結束程序。
 * 不這樣做的話，Chrome 會讓程序一直留著，也一直佔住 Chrome profile，下次啟動會得到「profile 使用中」。
 */
let shuttingDown = false;
async function shutdown(reason: string): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;
    console.error(`[Server] Shutting down (${reason}).`);
    try {
        await closeBrowser();
    } catch {}
    process.exit(0);
}

async function main() {
    const transport = new StdioServerTransport();
    process.stdin.on('end', () => void shutdown('stdin closed'));
    process.stdin.on('close', () => void shutdown('stdin closed'));
    process.on('SIGINT', () => void shutdown('SIGINT'));
    process.on('SIGTERM', () => void shutdown('SIGTERM'));
    await server.connect(transport);
    const enabled = enabledPlatforms().map(p => p.id).join(', ');
    console.error(`jobdeck-tw MCP server ${VERSION} running on stdio (enabled: ${enabled})`);
}

main().catch(error => {
    console.error("Server error:", error);
    process.exit(1);
});
