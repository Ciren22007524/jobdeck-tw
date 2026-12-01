import type { JobDetail, JobSummary } from '../../core/types';

/**
 * Cake 是 Next.js 網站，搜尋頁與職缺頁的資料都在 <script id="__NEXT_DATA__"> 的 JSON 裡。
 * 以下結構於 2026-12-01 用真實頁面確認（未登入狀態）：
 * - 搜尋頁 /jobs/<關鍵字>?page=N：props.pageProps.initialState.jobSearch
 *     activeFilterKey → viewsByFilterKey[key].pageMap[page] = ['cake:<jobPath>', …]
 *     entityByPathId['cake:<jobPath>'] = { path, title, description, locations[], salary{min,max,currency,type}, jobType, page{path,name} }
 *     viewsByFilterKey[key].pagination = { current_page, total_pages, per_page, total_entries }
 * - 職缺頁 /companies/<companyPath>/jobs/<jobPath>：props.pageProps.job（不存在時為 null，HTTP 404）、props.pageProps.company
 * - 登入狀態：props.pageProps.initialState.auth.kickoff.user（未登入時為 null）
 */

export const CAKE_ORIGIN = 'https://www.cake.me';

export function cakeJobUrl(companyPath: string, jobPath: string): string {
    return `${CAKE_ORIGIN}/companies/${encodeURIComponent(companyPath)}/jobs/${encodeURIComponent(jobPath)}`;
}

/** 從職缺網址取出公司與職缺代碼；不是職缺頁時回傳 null */
export function parseCakeJobUrl(url: string): { companyPath: string; jobPath: string } | null {
    let u: URL;
    try {
        u = new URL(url);
    } catch {
        return null;
    }
    const m = u.pathname.match(/^\/companies\/([^/]+)\/jobs\/([^/]+)\/?$/);
    if (!m) return null;
    return { companyPath: decodeURIComponent(m[1]), jobPath: decodeURIComponent(m[2]) };
}

const SALARY_TYPE: Record<string, string> = {
    per_hour: '時薪',
    per_day: '日薪',
    per_month: '月薪',
    per_year: '年薪',
};

function toAmount(value: unknown): number | null {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : null;
}

/** 依 Cake 提供的數字原樣格式化（不換算、不修正） */
export function formatCakeSalary(s: {
    min?: unknown; max?: unknown; currency?: string | null; type?: string | null; hidden?: boolean;
}): string {
    if (s.hidden) return '薪資未公開';
    const min = toAmount(s.min);
    const max = toAmount(s.max);
    if (min === null && max === null) return '薪資面議';
    const label = (s.type && SALARY_TYPE[s.type]) || s.type || '薪資';
    const fmt = (n: number) => n.toLocaleString('en-US');
    const range = min !== null && max !== null && min !== max
        ? `${fmt(min)} ~ ${fmt(max)}`
        : min !== null && max !== null ? fmt(min)
        : min !== null ? `${fmt(min)} 以上` : `最高 ${fmt(max as number)}`;
    return `${label} ${s.currency ? `${s.currency} ` : ''}${range}`;
}

/** 把 Cake 職缺內容的 HTML 轉成純文字（保留段落與條列的換行） */
export function cakeHtmlToText(html: string | null | undefined): string {
    if (!html) return '';
    return html
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<li[^>]*>/gi, '\n- ')
        .replace(/<\/li>/gi, '')
        .replace(/<\/(p|div|h[1-6]|ul|ol)>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .replace(/\n+- /g, '\n- ')
        .trim();
}

export interface CakeSearchPage {
    results: JobSummary[];
    total: number | null;
    totalPages: number | null;
}

/** 解析搜尋頁的 __NEXT_DATA__；結構不符時丟出錯誤（代表 Cake 改版） */
export function parseCakeSearch(nextData: any): CakeSearchPage {
    const js = nextData?.props?.pageProps?.initialState?.jobSearch;
    const key = js?.activeFilterKey;
    const view = key ? js?.viewsByFilterKey?.[key] : undefined;
    if (!js || !view || !js.entityByPathId) {
        throw new Error('Cake 搜尋頁的資料結構和預期不同（可能改版），請檢查 src/platforms/cake/parse.ts。');
    }
    const page = String(js.search?.page ?? view.pagination?.current_page ?? 1);
    const ids: string[] = view.pageMap?.[page] ?? [];
    const results: JobSummary[] = [];
    for (const id of ids) {
        const e = js.entityByPathId[id];
        if (!e?.path || !e?.page?.path) continue;
        results.push({
            platform: 'cake',
            id: `${e.page.path}/${e.path}`,
            title: e.title || '',
            company: e.page.name || '',
            salary: formatCakeSalary(e.salary ?? {}),
            location: Array.isArray(e.locations) ? e.locations.join('、') : '',
            url: cakeJobUrl(e.page.path, e.path),
            summary: e.description || '',
            extra: {
                jobType: e.jobType ?? null,
                seniorityLevel: e.seniorityLevel ?? null,
                updatedAt: e.contentUpdatedAt ?? null,
            },
        });
    }
    return {
        results,
        total: typeof view.pagination?.total_entries === 'number' ? view.pagination.total_entries : null,
        totalPages: typeof view.pagination?.total_pages === 'number' ? view.pagination.total_pages : null,
    };
}

/** 解析職缺頁的 __NEXT_DATA__；職缺不存在時回傳 null */
export function parseCakeJob(nextData: any, url: string): JobDetail | null {
    const pp = nextData?.props?.pageProps;
    if (!pp || !('job' in pp)) {
        throw new Error('Cake 職缺頁的資料結構和預期不同（可能改版），請檢查 src/platforms/cake/parse.ts。');
    }
    const job = pp.job;
    if (!job) return null;
    const company = pp.company ?? {};
    const locations: string[] = Array.isArray(job.locations)
        ? job.locations.map((l: any) => l?.full_name).filter(Boolean)
        : [];
    return {
        platform: 'cake',
        url,
        title: job.title || '',
        company: company.name || '',
        salary: formatCakeSalary({
            min: job.salary_min,
            max: job.salary_max,
            currency: job.salary_currency,
            type: job.salary_type,
            hidden: job.hide_salary_completely === true,
        }),
        location: locations.join('、'),
        description: cakeHtmlToText(job.description),
        // 未登入時頁面不帶應徵狀態；登入後的欄位尚未確認
        isApplied: null,
        extra: {
            requirements: cakeHtmlToText(job.requirements),
            jobType: job.job_type ?? null,
            seniorityLevel: job.seniority_level ?? null,
            remote: job.remote ?? null,
            minWorkExpYear: job.min_work_exp_year ?? null,
            numberOfOpenings: job.number_of_openings ?? null,
            /** 應徵時要回答的問題數；大於 0 代表應徵流程有問卷 */
            applicationQuestions: Array.isArray(job.job_questions) ? job.job_questions.length : null,
            companyUrl: company.path ? `${CAKE_ORIGIN}/companies/${encodeURIComponent(company.path)}` : null,
            updatedAt: job.content_updated_at ?? null,
        },
    };
}

/** 從任一 Cake 頁面的 __NEXT_DATA__ 判斷登入狀態；無法判斷時回傳 null */
export function cakeLoggedIn(nextData: any): boolean | null {
    const kickoff = nextData?.props?.pageProps?.initialState?.auth?.kickoff;
    if (!kickoff || !('user' in kickoff)) return null;
    return kickoff.user !== null && kickoff.user !== undefined;
}
