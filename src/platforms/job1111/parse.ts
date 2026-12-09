import type { JobDetail, JobSummary, SearchQuery } from '../../core/types';
import { normalizeTwPlace, splitLocations } from '../shared/filters';
import type { FilterName } from '../shared/filters';
import { truncateText } from '../shared/text';

/**
 * 1111 是 Nuxt 3 網站，資料在 __NUXT_DATA__（用 shared/nuxtData.ts 還原）。
 * 2026-12-09 用 jobdeck 的 Chrome 在真實網站確認（未登入）：
 * - 搜尋頁 /search/job?page=N&ks=<關鍵字>&c0=<縣市代碼,…>：
 *     data.apiJob.result.pagination = { page, limit, totalCount, totalPage }
 *     data.apiJob.result.hits[] = { jobId, title, companyName, salary（文字）, workCity{ name }, description,
 *       updateAt, industry{ name }, recruitCountString, isTop（置頂）}
 *   c0 用逗號分隔多個縣市（例如 100900,101200 = 台中市、彰化縣）。排序的網址參數尚未確認。
 * - 職缺頁 /job/<編號>/：data.getJobs = { company{ name }, description{ jobPosition, responsibilities, salary, jobTypes,
 *       shiftDescription, benefits, otherBenefits }, location{ workCityCodes[], workCityAddress },
 *       requirement{ experience, education, majors, languages, computerSkills, additional }, status{ isOpen } }
 *   職缺不存在時 getJobs 為 null。
 * - 登入狀態：data.user（未登入時為 null）。已登入時的內容尚未確認。
 * - 進站時有 1111 自己的背景驗證（captcha-gate）與 Cloudflare Turnstile，真的 Chrome 會自動通過。
 */

export const ORIGIN_1111 = 'https://www.1111.com.tw';

/** 縣市代碼：/api/v1/codeCategories 的 city 第二層（2026-12-09 取得） */
export const CITY_CODES_1111: Record<string, number> = {
    台北市: 100100, 新北市: 100200, 基隆市: 100300, 宜蘭縣: 100400, 桃園市: 100500, 新竹市: 100600,
    新竹縣: 100700, 苗栗縣: 100800, 台中市: 100900, 南投縣: 101100, 彰化縣: 101200, 雲林縣: 101300,
    嘉義市: 101400, 嘉義縣: 101500, 台南市: 101600, 高雄市: 101800, 屏東縣: 102000, 花蓮縣: 102100,
    台東縣: 102200, 澎湖縣: 102300, 金門縣: 102400, 連江縣: 102500,
};

/** 使用者輸入的地點 → 1111 縣市代碼；「新竹」同時對應新竹市與新竹縣 */
export function cityCodes1111(location: string): { codes: number[]; unmatched: string[] } {
    const codes = new Set<number>();
    const unmatched: string[] = [];
    for (const want of splitLocations(location)) {
        const hits = Object.entries(CITY_CODES_1111)
            .filter(([name]) => normalizeTwPlace(name).replace(/(市|縣)$/, '') === want);
        if (hits.length === 0) unmatched.push(want);
        for (const [, code] of hits) codes.add(code);
    }
    return { codes: [...codes], unmatched };
}

/** 1111 有套用的共用條件（location 只在對得到縣市代碼時才算） */
export const SUPPORTED_FILTERS_1111: readonly FilterName[] = ['excludeAds'];

export function build1111SearchUrl(q: SearchQuery): string {
    return build1111Search(q).url;
}

export function build1111Search(q: SearchQuery): { url: string; locationApplied: boolean; unmatchedLocations: string[] } {
    const url = new URL(`${ORIGIN_1111}/search/job`);
    url.searchParams.set('page', String(q.page && q.page > 1 ? q.page : 1));
    url.searchParams.set('ks', q.keyword);
    let locationApplied = false;
    let unmatchedLocations: string[] = [];
    if (q.location) {
        const { codes, unmatched } = cityCodes1111(q.location);
        if (codes.length) url.searchParams.set('c0', codes.join(','));
        locationApplied = codes.length > 0;
        unmatchedLocations = unmatched;
    }
    return { url: url.toString(), locationApplied, unmatchedLocations };
}

export function jobUrl1111(jobId: string | number): string {
    return `${ORIGIN_1111}/job/${jobId}/`;
}

export function parse1111JobUrl(url: string): string | null {
    let u: URL;
    try {
        u = new URL(url);
    } catch {
        return null;
    }
    const m = u.pathname.match(/^\/job\/(\d+)\/?$/);
    return m ? m[1] : null;
}

export interface Search1111Page {
    results: JobSummary[];
    total: number | null;
    totalPages: number | null;
}

/** 解析搜尋頁還原後的 __NUXT_DATA__ */
export function parse1111Search(nuxt: any, opts: { excludeAds?: boolean } = {}): Search1111Page {
    const result = nuxt?.data?.apiJob?.result;
    if (!result || !Array.isArray(result.hits)) {
        throw new Error('1111 搜尋頁的資料結構和預期不同（可能改版），請檢查 src/platforms/job1111/parse.ts。');
    }
    const results: JobSummary[] = [];
    for (const h of result.hits) {
        if (!h?.jobId || !h?.title) continue;
        if (opts.excludeAds && h.isTop) continue;
        results.push({
            platform: '1111',
            id: String(h.jobId),
            title: h.title,
            company: h.companyName || '',
            salary: h.salary || '',
            location: h.workCity?.name || '',
            url: jobUrl1111(h.jobId),
            summary: truncateText(h.description),
            extra: {
                industry: h.industry?.name ?? null,
                applicants: h.recruitCountString ?? null,
                updatedAt: h.updateAt ?? null,
                isTop: h.isTop === true,
            },
        });
    }
    const p = result.pagination ?? {};
    return {
        results,
        total: typeof p.totalCount === 'number' ? p.totalCount : null,
        totalPages: typeof p.totalPage === 'number' ? p.totalPage : null,
    };
}

function names(list: unknown): string[] {
    return Array.isArray(list) ? list.map((x: any) => x?.name).filter(Boolean) : [];
}

function experienceText(e: any): string {
    if (!e) return '';
    if (e.type === 'atLeastYears' && typeof e.value === 'number') return e.value > 0 ? `${e.value} 年以上` : '不拘';
    return e.name || (typeof e.value === 'number' ? `${e.value} 年` : '') || '';
}

/** 解析職缺頁還原後的 __NUXT_DATA__；職缺不存在時回傳 null */
export function parse1111Job(nuxt: any, url: string): JobDetail | null {
    const data = nuxt?.data;
    if (!data || !('getJobs' in data)) {
        throw new Error('1111 職缺頁的資料結構和預期不同（可能改版），請檢查 src/platforms/job1111/parse.ts。');
    }
    const j = data.getJobs;
    if (!j) return null;
    const d = j.description ?? {};
    const r = j.requirement ?? {};
    const loc = j.location ?? {};
    const cities = names(loc.workCityCodes).join('');
    const salary = d.salary ?? {};
    // type.name 是「面議（…）」時就是完整文字；是「月薪」「時薪」這類單位時要接上金額
    const fmt = (n: unknown) => typeof n === 'number' && n > 0 ? `${n.toLocaleString('en-US')}元` : '';
    const range = fmt(salary.from) && fmt(salary.to) && salary.from !== salary.to
        ? `${fmt(salary.from)}~${fmt(salary.to)}`
        : fmt(salary.from) ? `${fmt(salary.from)}${salary.isFixedSalary ? '' : '以上'}` : '';
    const unit: string = salary.type?.name || '';
    const salaryText = /面議|\d/.test(unit) || !range ? unit || range : `${unit} ${range}`;
    const requirements = [
        r.experience ? `工作經驗：${experienceText(r.experience)}` : '',
        names(r.education?.qualifications).length ? `學歷：${names(r.education?.qualifications).join('、')}` : '',
        names(r.majors).length ? `科系：${names(r.majors).join('、')}` : '',
        names(r.languages).length ? `語文：${names(r.languages).join('、')}` : '',
        names(r.computerSkills).length ? `電腦技能：${names(r.computerSkills).join('、')}` : '',
        r.additional ? `其他條件：\n${r.additional}` : '',
    ].filter(Boolean).join('\n');
    return {
        platform: '1111',
        url,
        title: d.jobPosition || '',
        company: j.company?.name || '',
        salary: salaryText,
        location: `${cities}${loc.workCityAddress || ''}`,
        description: d.responsibilities || '',
        // 未登入時頁面不帶應徵狀態；登入後的欄位尚未確認
        isApplied: null,
        extra: {
            requirements,
            jobTypes: names(d.jobTypes),
            workHours: d.shiftDescription ?? null,
            benefits: names(d.benefits),
            otherBenefits: d.otherBenefits ?? null,
            industry: names(j.company?.industries)[0] ?? null,
            isOpen: j.status?.isOpen ?? null,
            applicants: j.status?.numberOfApplicantsString ?? null,
            updatedAt: j.updatedAt ?? null,
            companyUrl: j.company?.id ? `${ORIGIN_1111}/corp/${j.company.id}/` : null,
        },
    };
}

/** 從任一頁面還原後的 __NUXT_DATA__ 判斷登入狀態；無法判斷時回傳 null */
export function loggedIn1111(nuxt: any): boolean | null {
    const data = nuxt?.data;
    if (!data || !('user' in data)) return null;
    return data.user !== null && data.user !== undefined;
}
