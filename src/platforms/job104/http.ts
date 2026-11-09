// 改寫自 YuJunWang/104-job-hunter-mcp@97af91c 的 src/browser.ts（ISC，見 NOTICE）
import type { Page } from 'playwright';
import { getPlatformPage, navigate } from '../../core/browser';
import { waitForTurn } from '../../core/pacing';

export const ORIGIN_104 = 'https://www.104.com.tw';

export interface FetchIn104Result {
    status: number;
    ok: boolean;
    text: string;
    json: any;
}

/**
 * 在 104 頁面內部發送 fetch。
 *
 * 為什麼不用 page.request：Playwright 的 APIRequestContext 不帶瀏覽器指紋
 * (sec-ch-ua 等)，會被 104 WAF 直接回 403；頁內 fetch 與真人操作完全相同。
 * fetch 是 same-origin，所以必須先確保頁面停在 www.104.com.tw。
 *
 * @param page 指定要在哪個分頁執行（預設為 104 平台分頁）
 */
export async function fetchIn104(
    url: string,
    init: { method?: 'GET' | 'POST' | 'DELETE'; body?: unknown; referrer?: string } = {},
    page?: Page
): Promise<FetchIn104Result> {
    const p = page ?? await getPlatformPage('104');
    if (!p.url().startsWith(ORIGIN_104)) {
        await navigate('104', p, init.referrer || `${ORIGIN_104}/`);
    }
    await waitForTurn('104');
    return p.evaluate(async ({ url, method, body, referrer }) => {
        const res = await fetch(url, {
            method,
            referrer,
            credentials: 'include',
            headers: {
                'Accept': 'application/json, text/plain, */*',
                'X-Requested-With': 'XMLHttpRequest',
                ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
            },
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        const text = await res.text();
        let json: any = null;
        try { json = JSON.parse(text); } catch { /* 非 JSON（例如 201 空 body 或 HTML 錯誤頁） */ }
        return { status: res.status, ok: res.ok, text, json };
    }, { url, method: init.method || 'GET', body: init.body, referrer: init.referrer });
}
