import { getPlatformPage, navigate } from '../../core/browser';
import { NotImplementedError, Platform, PlatformSearchResult, SearchQuery, hostMatches } from '../../core/types';
import { ignoredFilters } from '../shared/filters';
import { fetchJsonInPage } from '../shared/pageFetch';
import {
    YOURATOR_ORIGIN, YOURATOR_SUPPORTED_FILTERS, buildYouratorApiUrl, extractYouratorJobPage,
    parseYouratorJobPage, parseYouratorJobUrl, parseYouratorSearch, youratorLoggedIn,
} from './parse';

export { buildYouratorSearchUrl } from './parse';

const JOBS_PAGE = `${YOURATOR_ORIGIN}/jobs`;

export const yourator: Platform = {
    id: 'yourator',
    name: 'Yourator',
    status: 'experimental',
    // 2026-12-09 確認：/user/sign_in 是 404，正確的是 /users/sign_in
    loginUrl: 'https://www.yourator.co/users/sign_in',
    ownsUrl: (url: string) => hostMatches(url, 'yourator.co'),

    async checkSession() {
        const page = await getPlatformPage('yourator');
        await navigate('yourator', page, JOBS_PAGE);
        await page.waitForSelector('a', { timeout: 15000 }).catch(() => {});
        const loginLinks = await page.evaluate(() => Array.from(document.querySelectorAll('a'))
            .filter(a => /^(登入|註冊)$/.test(a.innerText.trim())).length);
        const loggedIn = youratorLoggedIn(loginLinks);
        return {
            platform: 'yourator',
            loggedIn,
            message: loggedIn === false
                ? '❌ Yourator 尚未登入。可以請 Claude 用 jobs_open_login 開登入頁，或執行 `npm run login -- yourator`。'
                : '頁面上沒有「登入」連結，應該已經登入（已登入的畫面尚未驗證過）。',
            currentUrl: page.url(),
        };
    },

    async search(q: SearchQuery): Promise<PlatformSearchResult> {
        const page = await getPlatformPage('yourator');
        const api = buildYouratorApiUrl(q);
        const json = await fetchJsonInPage('yourator', page, {
            origin: YOURATOR_ORIGIN, landingUrl: JOBS_PAGE, url: api.url, siteName: 'Yourator',
        });
        const parsed = parseYouratorSearch(json);
        const ignored = ignoredFilters(q, api.locationApplied
            ? [...YOURATOR_SUPPORTED_FILTERS, 'location']
            : YOURATOR_SUPPORTED_FILTERS);
        if (q.sort === 'salary' && !ignored.includes('sort')) ignored.push('sort');
        const notes: string[] = [];
        if (api.unmatchedLocations.length) notes.push(`這些地點在 Yourator 沒有對應的地區：${api.unmatchedLocations.join('、')}`);
        if (parsed.hasMore) notes.push('還有下一頁');
        return {
            platform: 'yourator',
            keyword: q.keyword,
            page: q.page ?? 1,
            total: null,
            results: parsed.results,
            ignoredFilters: ignored,
            ...(notes.length ? { hint: `${notes.join('；')}。Yourator 不提供總筆數。` } : { hint: 'Yourator 不提供總筆數。' }),
        };
    },

    async getDetails(url: string) {
        if (!parseYouratorJobUrl(url)) {
            throw new Error(`這不是 Yourator 的職缺網址：${url}（格式應為 https://www.yourator.co/companies/<公司>/jobs/<編號>）`);
        }
        const page = await getPlatformPage('yourator');
        const res = await navigate('yourator', page, url);
        if (res && res.status() === 404) throw new Error('Yourator 上找不到這個職缺，可能已經下架。');
        await page.waitForSelector('script[type="application/ld+json"]', { state: 'attached', timeout: 30000 })
            .catch(() => { throw new Error('Yourator 職缺頁沒有載入完成（可能停在驗證頁）。請在 Chrome 視窗中完成驗證後再試一次。'); });
        const data = await page.evaluate(extractYouratorJobPage);
        const detail = parseYouratorJobPage(data, url);
        if (!detail) throw new Error('Yourator 職缺頁的資料結構和預期不同（找不到 JobPosting），網站可能改版。');
        return detail;
    },

    async prepareApplication() {
        // 應徵流程需要登入，而且還沒在真實網站確認過
        throw new NotImplementedError('Yourator', '代填應徵');
    },
};
