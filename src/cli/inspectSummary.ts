/**
 * 把一份 JSON 摘要成「路徑 型別 長度」的幾行文字，方便看出網站資料的結構。
 * 陣列只展開第一個元素；字串只顯示長度不顯示內容，避免把個人資料印到終端機。
 */
export function summarizeJson(value: unknown, opts: { maxDepth?: number; maxLines?: number } = {}): string[] {
    const maxDepth = opts.maxDepth ?? 4;
    const maxLines = opts.maxLines ?? 60;
    const lines: string[] = [];
    let truncated = false;

    const describe = (v: unknown): string => {
        if (v === null) return 'null';
        if (Array.isArray(v)) return `array[${v.length}]`;
        if (typeof v === 'object') return `object{${Object.keys(v as object).length}}`;
        if (typeof v === 'string') return `string(${v.length})`;
        return typeof v;
    };

    const walk = (v: unknown, path: string, depth: number) => {
        if (lines.length >= maxLines) { truncated = true; return; }
        lines.push(`${path || '$'}: ${describe(v)}`);
        if (depth >= maxDepth || v === null || typeof v !== 'object') return;
        if (Array.isArray(v)) {
            if (v.length > 0) walk(v[0], `${path}[0]`, depth + 1);
            return;
        }
        for (const [k, child] of Object.entries(v as Record<string, unknown>)) {
            if (lines.length >= maxLines) { truncated = true; return; }
            walk(child, path ? `${path}.${k}` : k, depth + 1);
        }
    };

    walk(value, '', 0);
    if (truncated) lines.push(`…（只顯示前 ${maxLines} 行，完整內容在存下來的檔案裡）`);
    return lines;
}

/** 看起來像驗證頁或擋下自動化的回應 */
export function looksBlocked(status: number | null, title: string): boolean {
    if (status !== null && [403, 429, 449, 503].includes(status)) return true;
    return /just a moment|attention required|access denied|請稍候|驗證/i.test(title);
}

/** 把網址轉成可以當檔名的字串 */
export function urlToFileName(url: string, index: number): string {
    let base = url;
    try {
        const u = new URL(url);
        base = `${u.hostname}${u.pathname}`;
    } catch {}
    const safe = base.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80);
    return `${String(index).padStart(2, '0')}-${safe || 'response'}.json`;
}
