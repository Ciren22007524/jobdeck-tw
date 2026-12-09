import * as fs from 'fs';
import * as path from 'path';
import { REPO_ROOT } from './config';
import type { PlatformId } from './types';

/**
 * 執行紀錄與待送出的代填清單，存在專案目錄的 .jobdeck/（已在 .gitignore）：
 * - activity.jsonl：每次工具呼叫一行（時間、工具、平台、結果摘要），只保留最近 MAX_ENTRIES 筆
 * - pending.json：代填完成、等人確認送出的應徵
 * 讓 Claude 在新對話裡也查得到「上次做了什麼」「哪些代填還沒送出」。
 * 寫入失敗只記在 stderr，不影響工具本身。
 */

export const MAX_ENTRIES = 500;

let dataDir = path.join(REPO_ROOT, '.jobdeck');

/** 測試用：改用其他資料夾 */
export function setActivityDir(dir: string): void {
    dataDir = dir;
}

export interface ActivityEntry {
    at: string;
    tool: string;
    platforms?: PlatformId[];
    ok: boolean;
    summary: string;
}

export interface PendingApplication {
    platform: PlatformId;
    jobUrl: string;
    title?: string;
    preparedAt: string;
}

function file(name: string): string {
    return path.join(dataDir, name);
}

function ensureDir(): void {
    fs.mkdirSync(dataDir, { recursive: true });
}

export function logActivity(entry: Omit<ActivityEntry, 'at'>, now: Date = new Date()): void {
    try {
        ensureDir();
        const line = JSON.stringify({ at: now.toISOString(), ...entry }) + '\n';
        fs.appendFileSync(file('activity.jsonl'), line);
        const lines = fs.readFileSync(file('activity.jsonl'), 'utf-8').split('\n').filter(Boolean);
        // 超過上限一段才整理，避免每次都重寫檔案
        if (lines.length > MAX_ENTRIES + 100) {
            fs.writeFileSync(file('activity.jsonl'), lines.slice(-MAX_ENTRIES).join('\n') + '\n');
        }
    } catch (e) {
        console.error('[Activity] 無法寫入執行紀錄：', (e as Error).message);
    }
}

export function readActivity(limit: number = 30): ActivityEntry[] {
    try {
        const lines = fs.readFileSync(file('activity.jsonl'), 'utf-8').split('\n').filter(Boolean);
        return lines.slice(-limit).map(l => JSON.parse(l)).reverse();
    } catch {
        return [];
    }
}

export function listPending(): PendingApplication[] {
    try {
        const list = JSON.parse(fs.readFileSync(file('pending.json'), 'utf-8'));
        return Array.isArray(list) ? list : [];
    } catch {
        return [];
    }
}

function savePending(list: PendingApplication[]): void {
    try {
        ensureDir();
        fs.writeFileSync(file('pending.json'), JSON.stringify(list, null, 2));
    } catch (e) {
        console.error('[Activity] 無法寫入待送出清單：', (e as Error).message);
    }
}

/**
 * 記下一筆代填完成、等人送出的應徵。每個平台只有一個代填分頁，
 * 所以同一平台之前還沒送出的那筆畫面已經被取代，回傳給呼叫端提醒。
 */
export function addPending(p: Omit<PendingApplication, 'preparedAt'>, now: Date = new Date()): { replaced: PendingApplication[] } {
    const list = listPending();
    const replaced = list.filter(x => x.platform === p.platform && x.jobUrl !== p.jobUrl);
    const rest = list.filter(x => x.platform !== p.platform);
    savePending([...rest, { ...p, preparedAt: now.toISOString() }]);
    return { replaced };
}

/** 標記一筆待送出的應徵已處理（已送出或放棄）；回傳是否有找到 */
export function resolvePending(jobUrl: string): boolean {
    const list = listPending();
    const rest = list.filter(x => x.jobUrl !== jobUrl);
    if (rest.length === list.length) return false;
    savePending(rest);
    return true;
}
