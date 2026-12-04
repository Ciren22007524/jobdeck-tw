import * as fs from 'fs';
import * as path from 'path';
import type { Response } from 'playwright';
import { closeBrowser, getPlatformPage, navigate } from '../core/browser';
import { REPO_ROOT } from '../core/config';
import { findPlatformByUrl } from '../core/registry';
import { looksBlocked, summarizeJson, urlToFileName } from './inspectSummary';

/**
 * 用法：npm run inspect -- <網址> [<網址> …] [--wait=秒數]
 *
 * 用共用的 Chrome profile（你的登入狀態）開啟頁面，記錄：
 * - 頁面載入期間所有 JSON 回應（網址、狀態碼、結構摘要）
 * - 頁面內嵌的資料：Next.js 的 __NEXT_DATA__、schema.org 的 ld+json、常見的 window.__NUXT__ 等
 * - 頁面 HTML 與看起來像職缺的連結
 * 全部存到 .inspect/<平台>/<時間>/（已在 .gitignore）。開發新平台時用來看網站實際的資料結構。
 *
 * ⚠️ 登入狀態下存下來的檔案可能含有你的個人資料：不要 commit、不要分享，做成測試 fixture 前先去識別化。
 */

const WINDOW_STATE_NAMES = ['__NUXT__', '__INITIAL_STATE__', '__PRELOADED_STATE__', '__APOLLO_STATE__', '__NEXT_DATA__'];
const MAX_BODY_BYTES = 5 * 1024 * 1024;
const CHALLENGE_WAIT_MS = 30000;

function parseArgs(argv: string[]) {
    const urls: string[] = [];
    let waitSec = 5;
    for (const a of argv) {
        const m = a.match(/^--wait=(\d+)$/);
        if (m) waitSec = Number(m[1]);
        else urls.push(a);
    }
    return { urls, waitSec };
}

function stamp(): string {
    return new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-');
}

function save(dir: string, name: string, data: unknown): string {
    const file = path.join(dir, name);
    fs.writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data, null, 2));
    return file;
}

function printSummary(label: string, json: unknown) {
    console.log(`\n  ── ${label}`);
    for (const line of summarizeJson(json, { maxDepth: 4, maxLines: 40 })) console.log(`     ${line}`);
}

async function inspect(url: string, waitSec: number) {
    const platform = findPlatformByUrl(url);
    if (!platform) {
        console.error(`✗ 無法辨識平台：${url}（只支援 jobdeck 的平台網址）`);
        return;
    }
    const dir = path.join(REPO_ROOT, '.inspect', platform.id, stamp());
    fs.mkdirSync(dir, { recursive: true });
    console.log(`\n▶ ${platform.name}：${url}\n  存放位置：${dir}`);

    const page = await getPlatformPage(platform.id);
    const recorded: Array<{ url: string; status: number; file: string; json: unknown }> = [];
    let index = 0;
    const onResponse = async (res: Response) => {
        const ct = res.headers()['content-type'] || '';
        if (!ct.includes('json')) return;
        try {
            const body = await res.body();
            if (body.length > MAX_BODY_BYTES) return;
            const json = JSON.parse(body.toString('utf-8'));
            const file = save(dir, urlToFileName(res.url(), ++index), json);
            recorded.push({ url: res.url(), status: res.status(), file, json });
        } catch {
            // 非 JSON 或讀取失敗：略過
        }
    };
    page.on('response', onResponse);

    let status: number | null = null;
    try {
        const res = await navigate(platform.id, page, url);
        status = res?.status() ?? null;
    } catch (e) {
        console.error(`  ✗ 開啟失敗：${(e as Error).message}`);
    }
    await page.waitForTimeout(waitSec * 1000);
    // 還停在驗證頁的話，再等瀏覽器通過驗證（最多 CHALLENGE_WAIT_MS）
    const challengeDeadline = Date.now() + CHALLENGE_WAIT_MS;
    while (looksBlocked(null, await page.title().catch(() => '')) && Date.now() < challengeDeadline) {
        await page.waitForTimeout(1000);
    }
    // 通過驗證後頁面會重新載入，等它載完再讀
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    page.off('response', onResponse);

    const title = await page.title().catch(() => '');
    console.log(`  第一個回應狀態：${status ?? '未知'}${looksBlocked(status, '') ? '（可能是驗證頁）' : ''}｜目前網址：${page.url()}｜標題：${title}`);
    if (looksBlocked(null, title)) {
        console.log('  ⚠️ 看起來遇到驗證頁或被擋。如果 Chrome 視窗裡是驗證畫面，請手動完成後用 --wait 拉長等待時間再跑一次。');
    }

    // 頁面內嵌的資料
    const nextData = await page.evaluate(() => document.getElementById('__NEXT_DATA__')?.textContent ?? null).catch(() => null);
    if (nextData) {
        try {
            const json = JSON.parse(nextData);
            save(dir, 'embedded-__NEXT_DATA__.json', json);
            printSummary('內嵌資料 __NEXT_DATA__', json);
        } catch {}
    }
    const ld = await page.$$eval('script[type="application/ld+json"]', els => els.map(e => e.textContent || '')).catch(() => [] as string[]);
    ld.forEach((text, i) => {
        try {
            const json = JSON.parse(text);
            save(dir, `embedded-ld+json-${i}.json`, json);
            const type = Array.isArray(json) ? 'array' : (json?.['@type'] ?? (json?.['@graph'] ? '@graph' : '?'));
            console.log(`\n  ── 內嵌 ld+json #${i}：@type = ${JSON.stringify(type)}${type === 'JobPosting' ? '（可用 platforms/shared/jobPosting.ts 解析）' : ''}`);
        } catch {}
    });
    for (const name of WINDOW_STATE_NAMES.filter(n => n !== '__NEXT_DATA__')) {
        const text = await page.evaluate(n => {
            try {
                const v = (window as any)[n];
                return v === undefined ? null : JSON.stringify(v);
            } catch {
                return null;
            }
        }, name).catch(() => null);
        if (text) {
            const json = JSON.parse(text);
            save(dir, `embedded-window.${name}.json`, json);
            printSummary(`內嵌資料 window.${name}`, json);
        }
    }

    // 頁面載入期間的 JSON 回應
    console.log(`\n  JSON 回應：${recorded.length} 個`);
    for (const r of recorded) printSummary(`${r.status} ${r.url.slice(0, 140)}`, r.json);

    // HTML 與職缺連結
    save(dir, 'page.html', await page.content());
    const links = await page.$$eval('a[href]', as => Array.from(new Set(as.map(a => (a as HTMLAnchorElement).href)))).catch(() => [] as string[]);
    const jobLinks = links.filter(h => /job/i.test(h)).slice(0, 15);
    console.log(`\n  看起來像職缺的連結（前 ${jobLinks.length} 個）：`);
    for (const h of jobLinks) console.log(`     ${h}`);
}

async function main() {
    const { urls, waitSec } = parseArgs(process.argv.slice(2));
    if (urls.length === 0) {
        console.log('用法：npm run inspect -- <網址> [<網址> …] [--wait=秒數]');
        process.exit(2);
    }
    try {
        for (const url of urls) await inspect(url, waitSec);
    } finally {
        await closeBrowser();
    }
    console.log('\n完成。⚠️ .inspect/ 裡的檔案可能含個人資料，不要 commit 或分享；做成測試 fixture 前先去識別化。');
}

main().catch(async e => {
    console.error(e);
    await closeBrowser();
    process.exit(1);
});
