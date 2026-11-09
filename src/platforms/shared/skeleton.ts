import {
    NotImplementedError, Platform, PlatformId, SearchQuery, hostMatches,
} from '../../core/types';
import type { FilterName } from './filters';

export interface SkeletonSpec {
    id: PlatformId;
    name: string;
    domain: string;
    loginUrl: string;
    /** 未驗證：根據公開網址格式推測，尚未在真實網站確認 */
    buildSearchUrl(q: SearchQuery): string;
    supportedFilters: readonly FilterName[];
}

/**
 * 尚未實作的平台：只提供網址判斷與（未驗證的）搜尋網址，
 * 其餘方法丟出明確的 NotImplementedError，不用猜測的選擇器假裝能用。
 */
export function createSkeletonPlatform(spec: SkeletonSpec): Platform {
    return {
        id: spec.id,
        name: spec.name,
        status: 'experimental',
        loginUrl: spec.loginUrl,
        ownsUrl: (url: string) => hostMatches(url, spec.domain),
        async checkSession() {
            return {
                platform: spec.id,
                loggedIn: null,
                message: `${spec.name} 的登入檢查尚未實作。可執行 \`npm run login -- ${spec.id}\` 先登入。`,
            };
        },
        async search(q: SearchQuery) {
            throw new NotImplementedError(spec.name, `搜尋（預計網址：${spec.buildSearchUrl(q)}，未驗證）`);
        },
        async getDetails() {
            throw new NotImplementedError(spec.name, '職缺詳情');
        },
        async prepareApplication() {
            throw new NotImplementedError(spec.name, '代填應徵');
        },
    };
}
