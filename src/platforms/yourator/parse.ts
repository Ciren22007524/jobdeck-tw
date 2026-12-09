import type { JobDetail, JobSummary, SearchQuery } from '../../core/types';
import { findJobPosting, jobPostingToDetail } from '../shared/jobPosting';
import { normalizeTwPlace, splitLocations } from '../shared/filters';
import type { FilterName } from '../shared/filters';

/**
 * Yourator 的資料來源，2026-12-09 在真實網站確認（未登入）：
 * - 搜尋頁 /jobs?term[]=<關鍵字> 由前端呼叫 /api/v4/jobs 取得資料：
 *     參數 term[]、page、area[]（地區代碼，例如 TXG）、sort（newest／recent_updated／most_related）、
 *     remote_work[]（full／partial）
 *     回應 payload = { jobs[], hasMore, currentPage, nextPage }；沒有總筆數
 *     jobs[i] = { id, name, path, salary（已格式化的文字）, location, lastActiveAt, company{ brand, path }, thirdPartyUrl, externalSource }
 * - 職缺頁 /companies/<公司>/jobs/<id> 是伺服器產生的 HTML：
 *     有 schema.org JobPosting（標題、內容、公司、地點、張貼日期），但沒有薪資與條件；
 *     薪資、條件要求、員工福利在 h2.job-heading 標題後面的區塊。
 *     應徵按鈕文字：「立即應徵」，已應徵時為「已應徵」。
 *     未登入時導覽列有「登入」「註冊」連結。
 */

export const YOURATOR_ORIGIN = 'https://www.yourator.co';

/** /api/v4/areas 的地區代碼（2026-12-09 取得） */
export const YOURATOR_AREAS: Record<string, string> = {
    臺北市: 'TPE', 新北市: 'NWT', 桃園市: 'TAO', 臺中市: 'TXG', 臺南市: 'TNN', 高雄市: 'KHH',
    基隆市: 'KEE', 新竹市: 'HSZ', 新竹縣: 'HSQ', 苗栗縣: 'MIA', 雲林縣: 'YUN', 彰化縣: 'CHA',
    南投縣: 'NAN', 嘉義市: 'CYI', 嘉義縣: 'CYQ', 宜蘭縣: 'ILA', 花蓮縣: 'HUA', 臺東縣: 'TTT',
    屏東縣: 'PIF', 澎湖縣: 'PEN', 金門縣: 'KIN', 連江縣: 'LIE', 海外: 'oversea',
};

/**
 * 使用者輸入的地點 → 地區代碼。「新竹」同時對應新竹市與新竹縣。
 * 回傳 unmatched 讓呼叫端知道哪些地點沒有對應的代碼。
 */
export function youratorAreaCodes(location: string): { codes: string[]; unmatched: string[] } {
    const codes = new Set<string>();
    const unmatched: string[] = [];
    for (const want of splitLocations(location)) {
        const hits = Object.entries(YOURATOR_AREAS)
            .filter(([name]) => normalizeTwPlace(name).replace(/(市|縣)$/, '') === want || normalizeTwPlace(name) === want);
        if (hits.length === 0) unmatched.push(want);
        for (const [, code] of hits) codes.add(code);
    }
    return { codes: [...codes], unmatched };
}

export const YOURATOR_SORT: Partial<Record<NonNullable<SearchQuery['sort']>, string>> = {
    newest: 'newest',
};

/** Yourator 支援的共用搜尋條件（location 只在對得到地區代碼時才算有套用） */
export const YOURATOR_SUPPORTED_FILTERS: readonly FilterName[] = ['remote', 'sort'];

/** 搜尋 API 網址；unmatchedLocations 是對不到地區代碼的地點 */
export function buildYouratorApiUrl(q: SearchQuery): { url: string; locationApplied: boolean; unmatchedLocations: string[] } {
    const url = new URL(`${YOURATOR_ORIGIN}/api/v4/jobs`);
    url.searchParams.append('term[]', q.keyword);
    if (q.page && q.page > 1) url.searchParams.set('page', String(q.page));
    let locationApplied = false;
    let unmatchedLocations: string[] = [];
    if (q.location) {
        const { codes, unmatched } = youratorAreaCodes(q.location);
        for (const c of codes) url.searchParams.append('area[]', c);
        locationApplied = codes.length > 0;
        unmatchedLocations = unmatched;
    }
    if (q.sort && YOURATOR_SORT[q.sort]) url.searchParams.set('sort', YOURATOR_SORT[q.sort]!);
    if (q.remote === 'full' || q.remote === 'partial') url.searchParams.append('remote_work[]', q.remote);
    return { url: url.toString(), locationApplied, unmatchedLocations };
}

/** 給使用者看的搜尋頁網址（和 API 參數相同） */
export function buildYouratorSearchUrl(q: SearchQuery): string {
    const api = new URL(buildYouratorApiUrl(q).url);
    return `${YOURATOR_ORIGIN}/jobs${api.search}`;
}

export interface YouratorSearchPage {
    results: JobSummary[];
    hasMore: boolean | null;
}

export function parseYouratorSearch(json: any): YouratorSearchPage {
    const p = json?.payload;
    if (!p || !Array.isArray(p.jobs)) {
        throw new Error('Yourator 搜尋 API 的資料結構和預期不同（可能改版），請檢查 src/platforms/yourator/parse.ts。');
    }
    const results: JobSummary[] = [];
    for (const j of p.jobs) {
        if (!j?.path || !j?.name) continue;
        results.push({
            platform: 'yourator',
            id: String(j.id ?? j.path),
            title: j.name,
            company: j.company?.brand || '',
            salary: j.salary || '',
            location: j.location || '',
            url: `${YOURATOR_ORIGIN}${j.path}`,
            extra: {
                lastActiveAt: j.lastActiveAt ?? null,
                /** 這家公司改用其他網站收履歷（例如 Teamdoor）時的網址 */
                thirdPartyUrl: j.thirdPartyUrl ?? null,
                externalSource: j.externalSource ?? null,
            },
        });
    }
    return { results, hasMore: typeof p.hasMore === 'boolean' ? p.hasMore : null };
}

/** 職缺網址 → 公司與職缺 id；不是職缺頁時回傳 null */
export function parseYouratorJobUrl(url: string): { companyPath: string; jobId: string } | null {
    let u: URL;
    try {
        u = new URL(url);
    } catch {
        return null;
    }
    const m = u.pathname.match(/^\/companies\/([^/]+)\/jobs\/(\d+)\/?$/);
    return m ? { companyPath: decodeURIComponent(m[1]), jobId: m[2] } : null;
}

/** 在職缺頁的瀏覽器裡取出的原始資料（由 extractYouratorJobPage 產生） */
export interface YouratorJobPageData {
    ld: string[];
    sections: { heading: string; text: string }[];
    applyButtons: string[];
    loginLinks: number;
    jobType: string[];
}

/** 在瀏覽器裡執行：取出 ld+json、各段落標題與內容、應徵按鈕文字、登入連結數 */
export function extractYouratorJobPage(): YouratorJobPageData {
    const ld = Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map(s => s.textContent || '');
    const sections = Array.from(document.querySelectorAll('h2.job-heading')).map(h => {
        const parts: string[] = [];
        let n = h.nextElementSibling as HTMLElement | null;
        while (n && !n.matches('h2.job-heading')) {
            parts.push(n.innerText);
            n = n.nextElementSibling as HTMLElement | null;
        }
        return { heading: (h as HTMLElement).innerText.trim(), text: parts.join('\n').trim() };
    });
    const applyButtons = Array.from(document.querySelectorAll('a, button'))
        .map(b => (b as HTMLElement).innerText.trim())
        .filter(t => /應徵/.test(t) && t.length <= 10);
    const loginLinks = Array.from(document.querySelectorAll('a'))
        .filter(a => /^(登入|註冊)$/.test(a.innerText.trim())).length;
    const jobType = Array.from(document.querySelectorAll('.basic-info__job_type')).map(e => (e as HTMLElement).innerText.trim());
    return { ld, sections, applyButtons, loginLinks, jobType };
}

/**
 * 登入狀態：未登入時導覽列有「登入」「註冊」；沒有時「應該」已登入，
 * 但已登入的頁面還沒在真實網站確認過，所以回傳 null 並在訊息說明。
 */
export function youratorLoggedIn(loginLinks: number): boolean | null {
    return loginLinks > 0 ? false : null;
}

export function parseYouratorJobPage(data: YouratorJobPageData, url: string): JobDetail | null {
    const blocks: unknown[] = [];
    for (const t of data.ld) {
        try { blocks.push(JSON.parse(t)); } catch { /* 略過壞掉的 ld+json */ }
    }
    const jp = findJobPosting(blocks);
    if (!jp) return null;
    const detail = jobPostingToDetail(jp, 'yourator', url);
    const section = (name: string) => data.sections.find(s => s.heading === name)?.text ?? '';
    const content = section('工作內容');
    if (content) detail.description = content;
    const salary = section('薪資範圍');
    if (salary) detail.salary = salary.split('\n')[0].trim();
    const loggedIn = youratorLoggedIn(data.loginLinks);
    detail.isApplied = data.applyButtons.includes('已應徵')
        ? true
        : loggedIn === false ? null : data.applyButtons.includes('立即應徵') ? false : null;
    detail.extra = {
        ...detail.extra,
        requirements: section('條件要求'),
        benefits: section('員工福利'),
        jobType: data.jobType,
    };
    return detail;
}
