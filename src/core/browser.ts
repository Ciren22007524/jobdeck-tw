// 改寫自 YuJunWang/104-job-hunter-mcp@97af91c 的 src/browser.ts（ISC，見 NOTICE）
import { chromium } from 'playwright-extra';
import type { BrowserContext, Page } from 'playwright';
import stealthPlugin from 'puppeteer-extra-plugin-stealth';
import { ensureProfileUnlocked } from './singletonLock';
import { getConfig } from './config';
import { waitForTurn } from './pacing';
import type { PlatformId } from './types';

chromium.use(stealthPlugin());

/**
 * 所有平台共用一個 persistent context（一個 Chrome profile = 所有平台的登入狀態）。
 * - 每個平台有自己的分頁與排隊鎖，不同平台可以同時操作，同一平台依序執行。
 * - 代填應徵用 openDedicatedPage() 開的專用分頁，之後的工具不會碰它。
 */
let context: BrowserContext | null = null;
let launching: Promise<BrowserContext> | null = null;
const platformPages = new Map<PlatformId, Page>();
const dedicatedPages = new WeakSet<Page>();

async function launch(): Promise<BrowserContext> {
    const { profileDir } = getConfig();
    // 殘留的 SingletonLock 會讓 Chrome 啟動失敗；但 profile 使用中時刪掉它可能損毀 profile
    ensureProfileUnlocked(profileDir);

    console.error(`[Browser] Launching Chrome with profile: ${profileDir}`);
    try {
        const ctx = await chromium.launchPersistentContext(profileDir, {
            headless: false,
            channel: 'chrome', // 使用本機安裝的正式版 Chrome
            args: [
                '--no-first-run',
                '--no-default-browser-check',
                '--disable-popup-blocking',
                '--disable-extensions',
                '--window-size=1280,900',
            ],
            viewport: { width: 1280, height: 850 },
        });
        // 使用者手動關閉視窗或 Chrome crash 時重置狀態，下次呼叫會重新啟動
        ctx.on('close', () => {
            console.error('[Browser] BrowserContext closed. Resetting state.');
            context = null;
            platformPages.clear();
        });
        return ctx;
    } catch (error) {
        console.error('[Browser] Chrome 啟動失敗，請確認使用這個 profile 的 Chrome 視窗都已關閉。');
        throw error;
    }
}

/** 取得共用 context；並行呼叫只會啟動一次 Chrome */
export async function getContext(): Promise<BrowserContext> {
    if (context) return context;
    if (!launching) {
        launching = launch()
            .then(ctx => { context = ctx; return ctx; })
            .finally(() => { launching = null; });
    }
    return launching;
}

/** 取得平台專用分頁（不存在或已關閉就開新的） */
export async function getPlatformPage(platform: PlatformId): Promise<Page> {
    const existing = platformPages.get(platform);
    if (existing && !existing.isClosed()) return existing;

    const ctx = await getContext();
    const assigned = new Set(platformPages.values());
    // 啟動時 Chrome 會先開一個空白分頁，第一個平台直接拿來用
    const blank = ctx.pages().find(p =>
        !p.isClosed() && !assigned.has(p) && !dedicatedPages.has(p) && p.url() === 'about:blank'
    );
    const page = blank ?? await ctx.newPage();
    platformPages.set(platform, page);
    return page;
}

/** 開一個不會被其他工具重複使用的分頁（例如代填應徵，要留給人確認送出） */
export async function openDedicatedPage(): Promise<Page> {
    const ctx = await getContext();
    const page = await ctx.newPage();
    dedicatedPages.add(page);
    return page;
}

/** 依平台的最短間隔排隊後導航 */
export async function navigate(
    platform: PlatformId,
    page: Page,
    url: string,
    options: Parameters<Page['goto']>[1] = { waitUntil: 'domcontentloaded' }
) {
    await waitForTurn(platform);
    return page.goto(url, options);
}

export async function closeBrowser(): Promise<void> {
    if (!context) return;
    try {
        await context.close();
    } catch (e) {
        console.error('[Browser] Error while closing context:', (e as Error).message);
    } finally {
        context = null;
        platformPages.clear();
    }
}

/**
 * 同一平台的工具呼叫依序執行，避免同一個分頁的 goto 互相覆蓋。
 * 不同平台各自排隊，可以並行。
 */
const queues = new Map<PlatformId, Promise<unknown>>();
export function runExclusive<T>(platform: PlatformId, fn: () => Promise<T>): Promise<T> {
    const prev = queues.get(platform) ?? Promise.resolve();
    const result = prev.then(fn, fn);
    queues.set(platform, result.catch(() => {}));
    return result;
}
