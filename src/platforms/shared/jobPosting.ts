import type { Page } from 'playwright';
import type { JobDetail, PlatformId } from '../../core/types';
import { formatSalaryRange, htmlToText } from './text';

/**
 * schema.org JobPosting（https://schema.org/JobPosting）：多數求職網站為了 Google 職缺搜尋，
 * 會在職缺頁放 <script type="application/ld+json">。這是公開標準，各網站欄位大致相同，
 * 所以職缺詳情可以先用這個共用解析器；網站沒有提供時就要另外解析。
 * 2026-12-01 確認 Cake 的職缺頁有提供。其他平台要先用 `npm run inspect` 確認。
 */

/** 讀出頁面上所有 ld+json 區塊（解析失敗的略過） */
export async function readJsonLd(page: Page): Promise<unknown[]> {
    const texts = await page.$$eval('script[type="application/ld+json"]', els => els.map(e => e.textContent || ''));
    const out: unknown[] = [];
    for (const t of texts) {
        try {
            out.push(JSON.parse(t));
        } catch {
            // 有些網站的 ld+json 不是合法 JSON，略過
        }
    }
    return out;
}

function isJobPosting(o: any): boolean {
    const t = o?.['@type'];
    return t === 'JobPosting' || (Array.isArray(t) && t.includes('JobPosting'));
}

/** 從 ld+json 區塊中找出第一個 JobPosting（支援陣列與 @graph） */
export function findJobPosting(blocks: unknown[]): any | null {
    const queue: any[] = [...blocks];
    while (queue.length) {
        const o = queue.shift();
        if (Array.isArray(o)) { queue.push(...o); continue; }
        if (!o || typeof o !== 'object') continue;
        if (isJobPosting(o)) return o;
        if (Array.isArray(o['@graph'])) queue.push(...o['@graph']);
    }
    return null;
}

const UNIT_LABEL: Record<string, string> = {
    HOUR: '時薪', DAY: '日薪', WEEK: '週薪', MONTH: '月薪', YEAR: '年薪',
};

function asArray<T>(v: T | T[] | null | undefined): T[] {
    return v === null || v === undefined ? [] : Array.isArray(v) ? v : [v];
}

export function formatJobPostingSalary(baseSalary: any): string {
    if (!baseSalary) return '薪資面議';
    const v = baseSalary.value;
    const val = v && typeof v === 'object' ? v : { value: v };
    const unit = String(val.unitText || baseSalary.unitText || '').toUpperCase();
    return formatSalaryRange({
        min: val.minValue ?? val.value,
        max: val.maxValue ?? val.value,
        currency: baseSalary.currency ?? null,
        periodLabel: UNIT_LABEL[unit] ?? null,
    });
}

export function formatJobPostingLocation(jobLocation: any): string {
    const parts = asArray(jobLocation).map((loc: any) => {
        const a = loc?.address;
        if (!a) return loc?.name || '';
        if (typeof a === 'string') return a;
        return a.streetAddress
            // 有些網站的 addressRegion 和 addressLocality 都填同一個城市（例如 Yourator 的「高雄市」）
            || Array.from(new Set([a.addressRegion, a.addressLocality].filter(Boolean))).join('')
            || a.addressCountry
            || '';
    }).filter(Boolean);
    return Array.from(new Set(parts)).join('、');
}

/**
 * JobPosting → JobDetail。isApplied 一律為 null：公開的 ld+json 不帶個人應徵狀態。
 * @param now 用來判斷是否過期（測試時可以固定）
 */
export function jobPostingToDetail(jp: any, platform: PlatformId, url: string, now: Date = new Date()): JobDetail {
    const validThrough = jp.validThrough ? new Date(jp.validThrough) : null;
    const expired = validThrough !== null && !Number.isNaN(validThrough.getTime()) ? validThrough < now : null;
    const remote = asArray(jp.jobLocationType).some((t: any) => String(t).toUpperCase() === 'TELECOMMUTE');
    return {
        platform,
        url,
        title: jp.title || '',
        company: jp.hiringOrganization?.name || '',
        salary: formatJobPostingSalary(jp.baseSalary),
        location: formatJobPostingLocation(jp.jobLocation) || (remote ? '遠端' : ''),
        description: htmlToText(jp.description),
        isApplied: null,
        extra: {
            employmentType: asArray(jp.employmentType),
            datePosted: jp.datePosted ?? null,
            validThrough: jp.validThrough ?? null,
            expired,
            remote,
        },
    };
}
