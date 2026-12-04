import type { Page } from 'playwright';
import { getPlatformPage, navigate } from '../../core/browser';
import {
    JobDetail, NotImplementedError, Platform, PlatformSearchResult, SearchQuery, hostMatches,
} from '../../core/types';
import { ignoredFilters } from '../shared/filters';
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

/** Cloudflare 驗證通過後頁面才會出現 __NEXT_DATA__，最多等這麼久 */
const NEXT_DATA_TIMEOUT_MS = 30000;

async function openAndReadNextData(page: Page, url: string): Promise<any> {
    await navigate('cake', page, url);
    // 第一次載入可能先回 403 的 Cloudflare 驗證頁，瀏覽器通過後會自動載入真正的頁面，所以不看第一個狀態碼
    const found = await page.waitForSelector('#__NEXT_DATA__', { state: 'attached', timeout: NEXT_DATA_TIMEOUT_MS })
        .then(() => true, () => false);
    if (!found) {
        throw new Error('Cake 頁面沒有載入完成（可能停在 Cloudflare 驗證）。請在 Chrome 視窗中完成驗證後再試一次。');
    }
    const text = await page.evaluate(() => document.getElementById('__NEXT_DATA__')?.textContent ?? null);
    if (!text) throw new Error('讀不到 Cake 頁面資料（__NEXT_DATA__ 是空的）。');
    return JSON.parse(text);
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
                    ? '❌ Cake 尚未登入。請執行 `npm run login -- cake`。'
                    : '無法判斷 Cake 的登入狀態（頁面資料結構不同）。',
            currentUrl: page.url(),
        };
    },

    async search(q: SearchQuery): Promise<PlatformSearchResult> {
        const page = await getPlatformPage('cake');
        const data = await openAndReadNextData(page, buildCakeSearchUrl(q));
        const parsed = parseCakeSearch(data);
        const ignored = ignoredFilters(q, SUPPORTED_FILTERS);
        return {
            platform: 'cake',
            keyword: q.keyword,
            page: q.page ?? 1,
            total: parsed.total,
            results: parsed.results,
            ignoredFilters: ignored,
            ...(ignored.includes('location')
                ? { warning: 'Cake 的地點篩選尚未支援，結果可能包含海外職缺；可從每筆的 location 自行過濾。' }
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
