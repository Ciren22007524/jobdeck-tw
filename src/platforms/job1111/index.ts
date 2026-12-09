import type { Page } from 'playwright';
import { getPlatformPage } from '../../core/browser';
import { NotImplementedError, Platform, PlatformSearchResult, SearchQuery, hostMatches } from '../../core/types';
import { ignoredFilters } from '../shared/filters';
import { unflattenNuxtData } from '../shared/nuxtData';
import { openAndReadEmbeddedJson } from '../shared/pageData';
import {
    ORIGIN_1111, SUPPORTED_FILTERS_1111, build1111Search, loggedIn1111, parse1111Job, parse1111JobUrl, parse1111Search,
} from './parse';

export { build1111SearchUrl } from './parse';

async function openAndReadNuxt(page: Page, url: string): Promise<any> {
    // 1111 進站時有自己的背景驗證，通過後才載入真正的頁面；openAndReadEmbeddedJson 會等資料出現
    const flat = await openAndReadEmbeddedJson('1111', page, url, { siteName: '1111', selector: '#__NUXT_DATA__' });
    return unflattenNuxtData(flat);
}

export const job1111: Platform = {
    id: '1111',
    name: '1111 人力銀行',
    status: 'experimental',
    loginUrl: 'https://www.1111.com.tw/login/index',
    ownsUrl: (url: string) => hostMatches(url, '1111.com.tw'),

    async checkSession() {
        const page = await getPlatformPage('1111');
        const nuxt = await openAndReadNuxt(page, `${ORIGIN_1111}/`);
        const loggedIn = loggedIn1111(nuxt);
        return {
            platform: '1111',
            loggedIn,
            message: loggedIn === true
                ? '✅ 1111 已登入。'
                : loggedIn === false
                    ? '❌ 1111 尚未登入。可以請 Claude 用 jobs_open_login 開登入頁，或執行 `npm run login -- 1111`。'
                    : '無法判斷 1111 的登入狀態（頁面資料結構不同）。',
            currentUrl: page.url(),
        };
    },

    async search(q: SearchQuery): Promise<PlatformSearchResult> {
        const page = await getPlatformPage('1111');
        const built = build1111Search(q);
        const nuxt = await openAndReadNuxt(page, built.url);
        const parsed = parse1111Search(nuxt, { excludeAds: q.excludeAds });
        const ignored = ignoredFilters(q, built.locationApplied ? [...SUPPORTED_FILTERS_1111, 'location'] : SUPPORTED_FILTERS_1111);
        const notes: string[] = [];
        if (built.unmatchedLocations.length) notes.push(`這些地點在 1111 沒有對應的縣市：${built.unmatchedLocations.join('、')}`);
        if (parsed.totalPages) notes.push(`共 ${parsed.totalPages} 頁`);
        return {
            platform: '1111',
            keyword: q.keyword,
            page: q.page ?? 1,
            total: parsed.total,
            results: parsed.results,
            ignoredFilters: ignored,
            ...(notes.length ? { hint: notes.join('；') } : {}),
        };
    },

    async getDetails(url: string) {
        const id = parse1111JobUrl(url);
        if (!id) throw new Error(`這不是 1111 的職缺網址：${url}（格式應為 https://www.1111.com.tw/job/<編號>/）`);
        const page = await getPlatformPage('1111');
        const nuxt = await openAndReadNuxt(page, url);
        const detail = parse1111Job(nuxt, url);
        if (!detail) throw new Error('1111 上找不到這個職缺，可能已經下架。');
        return detail;
    },

    async prepareApplication() {
        // 應徵流程需要登入，而且還沒在真實網站確認過
        throw new NotImplementedError('1111', '代填應徵');
    },
};
