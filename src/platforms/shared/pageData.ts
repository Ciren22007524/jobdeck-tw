import type { Page } from 'playwright';
import { navigate } from '../../core/browser';
import type { PlatformId } from '../../core/types';

/** 遇到 Cloudflare 等驗證時，瀏覽器通過驗證後頁面才會出現資料，最多等這麼久 */
export const EMBEDDED_DATA_TIMEOUT_MS = 30000;

/**
 * 開啟頁面並讀取嵌在 <script> 裡的 JSON（例如 Next.js 的 <script id="__NEXT_DATA__">）。
 *
 * 不看第一個 HTTP 狀態碼：有些網站第一次會先回 403 的驗證頁，瀏覽器通過後才載入真正的頁面。
 * 等不到資料時丟出錯誤，請使用者在 Chrome 視窗完成驗證。
 */
export async function openAndReadEmbeddedJson(
    platform: PlatformId,
    page: Page,
    url: string,
    opts: { siteName: string; selector?: string; timeoutMs?: number }
): Promise<any> {
    const selector = opts.selector ?? '#__NEXT_DATA__';
    await navigate(platform, page, url);
    const found = await page.waitForSelector(selector, { state: 'attached', timeout: opts.timeoutMs ?? EMBEDDED_DATA_TIMEOUT_MS })
        .then(() => true, () => false);
    if (!found) {
        throw new Error(`${opts.siteName} 頁面沒有載入完成（可能停在驗證頁）。請在 Chrome 視窗中完成驗證後再試一次。`);
    }
    const text = await page.evaluate(sel => document.querySelector(sel)?.textContent ?? null, selector);
    if (!text) throw new Error(`讀不到 ${opts.siteName} 頁面資料（${selector} 是空的）。`);
    try {
        return JSON.parse(text);
    } catch {
        throw new Error(`${opts.siteName} 頁面資料不是 JSON（${selector}），網站可能改版。`);
    }
}
