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
 * 分頁數量固定，不會越開越多：
 * - 每個平台一個「自動分頁」（getPlatformPage）：搜尋、讀詳情等自動操作都在這裡，有排隊鎖。
 * - 每個平台最多一個「人工分頁」（getWorkPage）：登入、代填應徵這類要留給人看的畫面，
 *   自動操作不會碰它；同一平台下次登入或代填時重用（前一個畫面會被取代）。
 * - 管理頁只有一個（getDashboardPage）。
 * 分頁標題前面加上平台名稱（例如「【104】」「【104・待處理】」），分頁多的時候好認。
 */
let context: BrowserContext | null = null;
let launching: Promise<BrowserContext> | null = null;
const platformPages = new Map<PlatformId, Page>();
const workPages = new Map<PlatformId, Page>();
let dashboardPage: Page | null = null;
const reservedPages = new WeakSet<Page>();

export const PLATFORM_LABELS: Record<PlatformId, string> = {
    '104': '104', cake: 'Cake', yourator: 'Yourator', '1111': '1111', linkedin: 'LinkedIn',
};

/** 在頁面裡執行：讓 document.title 一直帶著前綴（網站改標題時再補上） */
function keepTitlePrefix(prefix: string) {
    const apply = () => {
        if (!document.title.startsWith(prefix)) document.title = prefix + document.title;
    };
    const watch = () => {
        apply();
        const title = document.querySelector('title');
        if (title) new MutationObserver(apply).observe(title, { childList: true, characterData: true, subtree: true });
        new MutationObserver(() => {
            if (!document.title.startsWith(prefix)) apply();
        }).observe(document.head || document.documentElement, { childList: true });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch);
    else watch();
}

async function labelPage(page: Page, prefix: string): Promise<void> {
    await page.addInitScript(keepTitlePrefix, prefix).catch(() => {});
    await page.evaluate(keepTitlePrefix, prefix).catch(() => {});
}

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
            workPages.clear();
            dashboardPage = null;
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

/** 取得平台的自動分頁（不存在或已關閉就開新的） */
export async function getPlatformPage(platform: PlatformId): Promise<Page> {
    const existing = platformPages.get(platform);
    if (existing && !existing.isClosed()) return existing;

    const ctx = await getContext();
    const assigned = new Set(platformPages.values());
    // 啟動時 Chrome 會先開一個空白分頁，第一個平台直接拿來用
    const blank = ctx.pages().find(p =>
        !p.isClosed() && !assigned.has(p) && !reservedPages.has(p) && p.url() === 'about:blank'
    );
    const page = blank ?? await ctx.newPage();
    platformPages.set(platform, page);
    await labelPage(page, `【${PLATFORM_LABELS[platform]}】`);
    return page;
}

/**
 * 取得平台的人工分頁：登入、代填應徵這類要留給人看的畫面。
 * 每個平台最多一個，下次登入或代填時重用；自動操作不會碰它。
 */
export async function getWorkPage(platform: PlatformId): Promise<Page> {
    const existing = workPages.get(platform);
    if (existing && !existing.isClosed()) return existing;
    const ctx = await getContext();
    const page = await ctx.newPage();
    reservedPages.add(page);
    workPages.set(platform, page);
    await labelPage(page, `【${PLATFORM_LABELS[platform]}・待處理】`);
    return page;
}

/** 取得管理頁分頁（只有一個） */
export async function getDashboardPage(): Promise<Page> {
    if (dashboardPage && !dashboardPage.isClosed()) return dashboardPage;
    const ctx = await getContext();
    dashboardPage = await ctx.newPage();
    reservedPages.add(dashboardPage);
    return dashboardPage;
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
        workPages.clear();
        dashboardPage = null;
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
