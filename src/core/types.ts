export const PLATFORM_IDS = ['104', 'cake', 'yourator', '1111', 'linkedin'] as const;
export type PlatformId = typeof PLATFORM_IDS[number];

export function isPlatformId(value: string): value is PlatformId {
    return (PLATFORM_IDS as readonly string[]).includes(value);
}

/** 各平台共用的搜尋條件；平台不支援的條件會列在 PlatformSearchResult.ignoredFilters */
export interface SearchQuery {
    keyword: string;
    location?: string;
    page?: number;
    /** 月薪下限（新台幣） */
    salaryMin?: number;
    excludeNegotiable?: boolean;
    /** 排除付費廣告／置頂職缺 */
    excludeAds?: boolean;
    remote?: 'full' | 'partial' | 'any';
    jobType?: 'fulltime' | 'parttime';
    sort?: 'relevance' | 'newest' | 'salary';
}

export interface JobSummary {
    platform: PlatformId;
    id: string;
    title: string;
    company: string;
    salary: string;
    location: string;
    url: string;
    summary?: string;
    skills?: string[];
    /** 平台專屬欄位（例如 104 的應徵人數區間） */
    extra?: Record<string, unknown>;
}

export interface PlatformSearchResult {
    platform: PlatformId;
    keyword: string;
    page: number;
    total: number | null;
    results: JobSummary[];
    /** 這個平台不支援、因此沒有套用的條件 */
    ignoredFilters: string[];
    warning?: string;
    hint?: string;
}

export interface JobDetail {
    platform: PlatformId;
    url: string;
    title: string;
    company: string;
    salary: string;
    location: string;
    description: string;
    /** null 代表無法判斷 */
    isApplied: boolean | null;
    extra?: Record<string, unknown>;
}

export interface SessionStatus {
    platform: PlatformId;
    /** null 代表無法判斷 */
    loggedIn: boolean | null;
    message: string;
    currentUrl?: string | null;
}

export interface PrepareArgs {
    jobUrl: string;
    coverLetterText?: string;
    templateTitle?: string;
    /** 代填完成後截圖存檔 */
    screenshot?: boolean;
}

export type PrepareStatus =
    | 'ready'            // 已代填，等人確認後親手送出
    | 'already_applied'
    | 'job_closed'
    | 'needs_login'
    | 'needs_human'      // 流程有無法安全代填的步驟（問卷、上傳檔案等），已停下交給人
    | 'error';

export interface PrepareResult {
    platform: PlatformId;
    status: PrepareStatus;
    message: string;
    /** status 為 error 時，失敗在哪一步 */
    failedStep?: string;
    screenshotPath?: string | null;
    warnings?: string[];
    details?: Record<string, unknown>;
}

export interface CoverLetterTemplate {
    title: string;
    content: string;
    isDefault: boolean;
}

export interface CoverLetterResult {
    platform: PlatformId;
    templates: CoverLetterTemplate[];
}

export interface Platform {
    id: PlatformId;
    name: string;
    status: 'stable' | 'experimental';
    /** false 的平台必須在設定檔明確啟用 */
    defaultEnabled: boolean;
    /** 預設兩次導航之間的最短間隔（毫秒），可在設定檔覆寫 */
    defaultMinIntervalMs: number;
    loginUrl: string;
    /** 只依 hostname 判斷，不看 query string */
    ownsUrl(url: string): boolean;
    checkSession(): Promise<SessionStatus>;
    search(q: SearchQuery): Promise<PlatformSearchResult>;
    getDetails(url: string): Promise<JobDetail>;
    /** 只代填，絕不按下最後的送出鍵 */
    prepareApplication(args: PrepareArgs): Promise<PrepareResult>;
    getCoverLetters?(jobUrl: string): Promise<CoverLetterResult>;
}

export class NotImplementedError extends Error {
    constructor(platform: string, feature: string) {
        super(`${platform} 的「${feature}」尚未實作：需要在實際網站上確認網址、API 與頁面結構後才能啟用。`);
        this.name = 'NotImplementedError';
    }
}

/** 判斷 url 的 hostname 是否為 domain 本身或其子網域 */
export function hostMatches(url: string, domain: string): boolean {
    let host: string;
    try {
        host = new URL(url).hostname.toLowerCase();
    } catch {
        return false;
    }
    return host === domain || host.endsWith(`.${domain}`);
}
