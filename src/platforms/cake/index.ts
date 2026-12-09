import type { Page } from 'playwright';
import { getPlatformPage } from '../../core/browser';
import {
    JobDetail, NotImplementedError, Platform, PlatformSearchResult, SearchQuery, hostMatches,
} from '../../core/types';
import { ignoredFilters, matchesLocation } from '../shared/filters';
import { openAndReadEmbeddedJson } from '../shared/pageData';
import { CAKE_ORIGIN, cakeLoggedIn, parseCakeJob, parseCakeJobUrl, parseCakeSearch } from './parse';

/**
 * Cake 的搜尋網址格式為 /jobs/<關鍵字>?page=N。
 * 2026-12-01 確認：/jobs?q=java 會 308 轉到 /jobs/java；?page=2 會回第 2 頁。
 */
export function buildCakeSearchUrl(q: SearchQuery): string {
    const url = new URL(`${CAKE_ORIGIN}/jobs/${encodeURIComponent(q.keyword)}`);
    if (q.page && q.page > 1) url.searchParams.set('page', String(q.page));
    return url.toString();
}

/** 目前只支援關鍵字與頁數；其他條件的網址格式尚未確認 */
const SUPPORTED_FILTERS = [] as const;

function openAndReadNextData(page: Page, url: string): Promise<any> {
    return openAndReadEmbeddedJson('cake', page, url, { siteName: 'Cake' });
}

export const cake: Platform = {
    id: 'cake',
    name: 'Cake',
    status: 'experimental',
    // 2026-12-01 確認：舊網址 /users/sign_in 會轉到這裡
    loginUrl: 'https://www.cake.me/users/sign-in',
    ownsUrl: (url: string) => hostMatches(url, 'cake.me'),

    async checkSession() {
        const page = await getPlatformPage('cake');
        const data = await openAndReadNextData(page, `${CAKE_ORIGIN}/jobs`);
        const loggedIn = cakeLoggedIn(data);
        return {
            platform: 'cake',
            loggedIn,
            message: loggedIn === true
                ? '✅ Cake 已登入。'
                : loggedIn === false
                    ? '❌ Cake 尚未登入。可以請 Claude 用 jobs_open_login 開登入頁，或執行 `npm run login -- cake`。'
                    : '無法判斷 Cake 的登入狀態（頁面資料結構不同）。',
            currentUrl: page.url(),
        };
    },

    async search(q: SearchQuery): Promise<PlatformSearchResult> {
        const page = await getPlatformPage('cake');
        const data = await openAndReadNextData(page, buildCakeSearchUrl(q));
        const parsed = parseCakeSearch(data);
        // Cake 的地點條件網址格式未確認，改用每筆職缺的地點文字在本頁過濾
        const ignored = ignoredFilters(q, SUPPORTED_FILTERS).filter(f => f !== 'location');
        const results = q.location
            ? parsed.results.filter(r => matchesLocation(r.location, q.location!))
            : parsed.results;
        return {
            platform: 'cake',
            keyword: q.keyword,
            page: q.page ?? 1,
            total: parsed.total,
            results,
            ignoredFilters: ignored,
            ...(q.location
                ? {
                    hint: `Cake 不支援地點條件，已用職缺地點在本頁過濾（本頁 ${parsed.results.length} 筆中符合 ${results.length} 筆）；`
                        + `total 是過濾前的總數，翻頁可以看更多。`,
                }
                : {}),
        };
    },

    async getDetails(url: string): Promise<JobDetail> {
        const ids = parseCakeJobUrl(url);
        if (!ids) throw new Error(`這不是 Cake 的職缺網址：${url}（格式應為 https://www.cake.me/companies/<公司>/jobs/<職缺>）`);
        const page = await getPlatformPage('cake');
        const data = await openAndReadNextData(page, url);
        const detail = parseCakeJob(data, url);
        if (!detail) throw new Error('Cake 上找不到這個職缺，可能已經下架。');
        return detail;
    },

    async prepareApplication() {
        // 應徵流程需要登入，而且還沒在真實網站確認過
        throw new NotImplementedError('Cake', '代填應徵');
    },
};
