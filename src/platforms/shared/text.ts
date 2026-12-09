/**
 * 各平台共用的文字處理：職缺內容常是 HTML，薪資常是「最低／最高／幣別／計薪單位」幾個欄位。
 */

/** 把職缺內容的 HTML 轉成純文字（保留段落與條列的換行） */
export function htmlToText(html: string | null | undefined): string {
    if (!html) return '';
    return html
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<li[^>]*>/gi, '\n- ')
        .replace(/<\/li>/gi, '')
        .replace(/<\/(p|div|h[1-6]|ul|ol)>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .replace(/\n+- /g, '\n- ')
        .trim();
}

function toAmount(value: unknown): number | null {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * 依平台提供的數字原樣格式化薪資（不換算、不修正）。
 * @param s.periodLabel 計薪單位的中文，例如「月薪」「年薪」；沒有就寫「薪資」
 */
export function formatSalaryRange(s: {
    min?: unknown; max?: unknown; currency?: string | null; periodLabel?: string | null; hidden?: boolean;
}): string {
    if (s.hidden) return '薪資未公開';
    const min = toAmount(s.min);
    const max = toAmount(s.max);
    if (min === null && max === null) return '薪資面議';
    const fmt = (n: number) => n.toLocaleString('en-US');
    const range = min !== null && max !== null && min !== max
        ? `${fmt(min)} ~ ${fmt(max)}`
        : min !== null && max !== null ? fmt(min)
        : min !== null ? `${fmt(min)} 以上` : `最高 ${fmt(max as number)}`;
    return `${s.periodLabel || '薪資'} ${s.currency ? `${s.currency} ` : ''}${range}`;
}

/** 搜尋結果的摘要上限：完整內容請用職缺詳情查 */
export const SUMMARY_MAX_CHARS = 300;

/** 把長文字壓成一行並截斷，超過時結尾加「…」 */
export function truncateText(text: string | null | undefined, max: number = SUMMARY_MAX_CHARS): string {
    if (!text) return '';
    const oneLine = text.replace(/\s+/g, ' ').trim();
    return oneLine.length > max ? `${oneLine.slice(0, max).trimEnd()}…` : oneLine;
}
