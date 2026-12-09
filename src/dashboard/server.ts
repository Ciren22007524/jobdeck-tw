import * as http from 'http';
import type { AddressInfo } from 'net';
import { getConfig } from '../core/config';
import { ALL_PLATFORMS, isEnabled } from '../core/registry';
import { runExclusive } from '../core/browser';
import { isPlatformId, Platform, PlatformId } from '../core/types';
import { dashboardHtml } from './page';

/**
 * 管理頁：在 MCP server 程序裡開一個只聽 127.0.0.1 的小型 HTTP 伺服器，
 * 頁面開在 jobdeck 的 Chrome 裡，所以「登入」「開啟網站」連結用的是同一個 Chrome profile。
 * 登入狀態由各平台的 checkSession 檢查（和 jobs_check_session 相同）。
 */

/** 各平台的首頁（「開啟網站」按鈕） */
const SITE_URLS: Record<PlatformId, string> = {
    '104': 'https://www.104.com.tw/',
    cake: 'https://www.cake.me/',
    yourator: 'https://www.yourator.co/',
    '1111': 'https://www.1111.com.tw/',
    linkedin: 'https://www.linkedin.com/',
};

/** 各平台已實作的功能（給管理頁顯示；未實作的方法會丟 NotImplementedError） */
export const PLATFORM_FEATURES: Record<PlatformId, Record<string, boolean>> = {
    '104': { search: true, details: true, session: true, apply: true, coverLetters: true },
    cake: { search: true, details: true, session: true, apply: false },
    yourator: { search: true, details: true, session: true, apply: false },
    '1111': { search: true, details: true, session: true, apply: false },
    linkedin: { search: false, details: false, session: false, apply: false },
};

export function platformSummaries(version: string) {
    const cfg = getConfig();
    return {
        version,
        profileDir: cfg.profileDir,
        platforms: ALL_PLATFORMS.map((p: Platform) => ({
            id: p.id,
            name: p.name,
            status: p.status,
            enabled: cfg.platforms[p.id].enabled,
            loginUrl: p.loginUrl,
            siteUrl: SITE_URLS[p.id],
            features: PLATFORM_FEATURES[p.id],
        })),
    };
}

async function checkStatuses(ids: PlatformId[]) {
    const statuses: Record<string, unknown> = {};
    await Promise.all(ids.map(async id => {
        const p = ALL_PLATFORMS.find(x => x.id === id)!;
        try {
            statuses[id] = await runExclusive(id, () => p.checkSession());
        } catch (e) {
            statuses[id] = { platform: id, loggedIn: null, error: e instanceof Error ? e.message : String(e) };
        }
    }));
    return statuses;
}

let server: http.Server | null = null;
let serverUrl: string | null = null;

/** 啟動管理頁伺服器（已啟動就沿用），回傳網址 */
export async function startDashboard(version: string): Promise<string> {
    if (server && serverUrl) return serverUrl;
    server = http.createServer(async (req, res) => {
        const url = new URL(req.url || '/', 'http://127.0.0.1');
        const send = (code: number, type: string, body: string) => {
            res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
            res.end(body);
        };
        try {
            if (req.method !== 'GET') return send(405, 'text/plain; charset=utf-8', 'Method not allowed');
            if (url.pathname === '/') return send(200, 'text/html; charset=utf-8', dashboardHtml());
            if (url.pathname === '/api/platforms') return send(200, 'application/json; charset=utf-8', JSON.stringify(platformSummaries(version)));
            if (url.pathname === '/api/status') {
                const ids = (url.searchParams.get('platforms') || '').split(',').filter(isPlatformId).filter(isEnabled);
                return send(200, 'application/json; charset=utf-8', JSON.stringify({ statuses: await checkStatuses(ids) }));
            }
            return send(404, 'text/plain; charset=utf-8', 'Not found');
        } catch (e) {
            return send(500, 'application/json; charset=utf-8', JSON.stringify({ error: e instanceof Error ? e.message : String(e) }));
        }
    });
    await new Promise<void>((resolve, reject) => {
        server!.once('error', reject);
        // 只聽本機，連接埠由系統分配
        server!.listen(0, '127.0.0.1', () => resolve());
    });
    server.unref();
    serverUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
    return serverUrl;
}
