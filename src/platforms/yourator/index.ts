import { createSkeletonPlatform } from '../shared/skeleton';
import type { SearchQuery } from '../../core/types';

/** 未驗證：Yourator 的職缺搜尋網址格式為 /jobs?term[]=<關鍵字> */
export function buildYouratorSearchUrl(q: SearchQuery): string {
    const url = new URL('https://www.yourator.co/jobs');
    url.searchParams.append('term[]', q.keyword);
    if (q.page && q.page > 1) url.searchParams.set('page', String(q.page));
    return url.toString();
}

export const yourator = createSkeletonPlatform({
    id: 'yourator',
    name: 'Yourator',
    domain: 'yourator.co',
    loginUrl: 'https://www.yourator.co/user/sign_in',
    buildSearchUrl: buildYouratorSearchUrl,
    supportedFilters: [],
});
