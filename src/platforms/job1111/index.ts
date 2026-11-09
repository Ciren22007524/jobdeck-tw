import { createSkeletonPlatform } from '../shared/skeleton';
import type { SearchQuery } from '../../core/types';

/** 未驗證：1111 的職缺搜尋網址格式為 /search/job?ks=<關鍵字> */
export function build1111SearchUrl(q: SearchQuery): string {
    const url = new URL('https://www.1111.com.tw/search/job');
    url.searchParams.set('ks', q.keyword);
    if (q.page && q.page > 1) url.searchParams.set('page', String(q.page));
    return url.toString();
}

export const job1111 = createSkeletonPlatform({
    id: '1111',
    name: '1111 人力銀行',
    domain: '1111.com.tw',
    loginUrl: 'https://www.1111.com.tw/login/index',
    buildSearchUrl: build1111SearchUrl,
    supportedFilters: [],
});
