import { createSkeletonPlatform } from '../shared/skeleton';
import type { SearchQuery } from '../../core/types';

/** 未驗證：Cake 的職缺搜尋網址格式為 /jobs/<關鍵字> */
export function buildCakeSearchUrl(q: SearchQuery): string {
    const url = new URL(`https://www.cake.me/jobs/${encodeURIComponent(q.keyword)}`);
    if (q.page && q.page > 1) url.searchParams.set('page', String(q.page));
    return url.toString();
}

export const cake = createSkeletonPlatform({
    id: 'cake',
    name: 'Cake',
    domain: 'cake.me',
    loginUrl: 'https://www.cake.me/users/sign_in',
    buildSearchUrl: buildCakeSearchUrl,
    supportedFilters: [],
});
