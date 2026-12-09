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

/** 地名正規化：「台」統一成「臺」、去掉空白，方便比對（台中 → 臺中） */
export function normalizeTwPlace(s: string): string {
    return s.replace(/台/g, '臺').replace(/\s+/g, '').toLowerCase();
}

/** 把使用者輸入的地點拆成多個條件，例如「台北、新北」→ ['臺北', '新北'] */
export function splitLocations(location: string): string[] {
    return location
        .split(/[、,，/／;；|]+/)
        .map(s => normalizeTwPlace(s).replace(/(市|縣)$/, ''))
        .filter(Boolean);
}

/**
 * 平台不支援地點條件時，用職缺的地點文字自己過濾：只要符合任一個條件就保留。
 * 例如條件「台中」會符合「西屯區, 台中市, 台灣」。
 */
export function matchesLocation(jobLocation: string, location: string): boolean {
    const wanted = splitLocations(location);
    if (wanted.length === 0) return true;
    const loc = normalizeTwPlace(jobLocation);
    return wanted.some(w => loc.includes(w));
}
