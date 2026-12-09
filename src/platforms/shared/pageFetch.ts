import type { Page } from 'playwright';
import { navigate } from '../../core/browser';
import { waitForTurn } from '../../core/pacing';
import type { PlatformId } from '../../core/types';

/**
 * 在平台頁面內用 fetch 呼叫網站自己的 JSON API。
 * 和 104 的做法相同：頁內 fetch 帶著真實瀏覽器的 cookie 與指紋，直接從 Node 發請求常被擋。
 * fetch 是 same-origin，頁面不在 origin 上時先導航到 landingUrl。
 */
export async function fetchJsonInPage(
    platform: PlatformId,
    page: Page,
    opts: { origin: string; landingUrl: string; url: string; siteName: string }
): Promise<any> {
    if (!page.url().startsWith(opts.origin)) {
        await navigate(platform, page, opts.landingUrl);
    }
    await waitForTurn(platform);
    const res = await page.evaluate(async (url: string) => {
        const r = await fetch(url, { credentials: 'include', headers: { Accept: 'application/json' } });
        return { status: r.status, text: await r.text() };
    }, opts.url);
    if (res.status < 200 || res.status >= 300) {
        throw new Error(`${opts.siteName} API 回應 HTTP ${res.status}（${opts.url}）。可能需要在 Chrome 視窗完成驗證，或網站改版。`);
    }
    try {
        return JSON.parse(res.text);
    } catch {
        throw new Error(`${opts.siteName} API 回應不是 JSON（${opts.url}），網站可能改版。`);
    }
}
