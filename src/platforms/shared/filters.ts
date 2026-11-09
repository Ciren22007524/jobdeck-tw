import type { SearchQuery } from '../../core/types';

/** keyword 與 page 每個平台都支援，其他條件依平台而定 */
export type FilterName = Exclude<keyof SearchQuery, 'keyword' | 'page'>;

/** 列出使用者有設定、但平台不支援（因此沒有套用）的條件 */
export function ignoredFilters(q: SearchQuery, supported: readonly FilterName[]): string[] {
    const set: FilterName[] = [];
    if (q.location) set.push('location');
    if (q.salaryMin) set.push('salaryMin');
    if (q.excludeNegotiable) set.push('excludeNegotiable');
    if (q.excludeAds) set.push('excludeAds');
    if (q.remote) set.push('remote');
    if (q.jobType) set.push('jobType');
    if (q.sort && q.sort !== 'relevance') set.push('sort');
    return set.filter(f => !supported.includes(f));
}
