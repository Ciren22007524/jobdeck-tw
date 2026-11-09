import { createSkeletonPlatform } from '../shared/skeleton';
import type { SearchQuery } from '../../core/types';

const PAGE_SIZE = 25;

/** 未驗證：LinkedIn 的職缺搜尋網址格式為 /jobs/search/?keywords=&location=&start= */
export function buildLinkedInSearchUrl(q: SearchQuery): string {
    const url = new URL('https://www.linkedin.com/jobs/search/');
    url.searchParams.set('keywords', q.keyword);
    url.searchParams.set('location', q.location || 'Taiwan');
    const page = q.page && q.page > 1 ? q.page : 1;
    if (page > 1) url.searchParams.set('start', String((page - 1) * PAGE_SIZE));
    return url.toString();
}

/**
 * LinkedIn 對自動化特別嚴格，帳號被限制的代價高：
 * 預設關閉（必須在設定檔明確啟用），導航間隔也明顯比其他平台長（見 core/config.ts）。
 */
export const linkedin = createSkeletonPlatform({
    id: 'linkedin',
    name: 'LinkedIn',
    domain: 'linkedin.com',
    loginUrl: 'https://www.linkedin.com/login',
    buildSearchUrl: buildLinkedInSearchUrl,
    supportedFilters: ['location'],
});
