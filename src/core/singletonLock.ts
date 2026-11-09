import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

/**
 * Chrome 用 profile 目錄裡的 SingletonLock 防止兩個程序同時開同一個 profile。
 * Linux / macOS 上它是一個 symlink，指向「主機名-PID」；Windows 上是一般檔案，使用中時無法刪除。
 */
export interface LockOwner {
    host: string;
    pid: number;
}

export function parseLockTarget(target: string): LockOwner | null {
    const m = target.match(/^(.+)-(\d+)$/);
    if (!m) return null;
    return { host: m[1], pid: Number(m[2]) };
}

export type LockDecision =
    | { action: 'none' }
    | { action: 'remove'; reason: string }
    | { action: 'in_use'; reason: string };

/**
 * 決定要怎麼處理 SingletonLock（純函式，方便測試）。
 * - 鎖的主人在本機且仍存活：profile 使用中，不可刪除。
 * - 鎖的主人在別台主機：無法確認是否存活，保守視為使用中。
 * - 鎖的主人已結束：殘留的鎖，可以刪除。
 */
export function decideLock(
    target: string | null,
    localHost: string,
    isAlive: (pid: number) => boolean
): LockDecision {
    if (target === null) return { action: 'none' };
    const owner = parseLockTarget(target);
    if (!owner) {
        return { action: 'in_use', reason: `無法解讀 SingletonLock 內容「${target}」，為避免損毀 profile 不予刪除。` };
    }
    if (owner.host !== localHost) {
        return { action: 'in_use', reason: `profile 由另一台主機（${owner.host}）的 Chrome 鎖定。` };
    }
    if (isAlive(owner.pid)) {
        return { action: 'in_use', reason: `profile 正由 PID ${owner.pid} 的程序使用中。` };
    }
    return { action: 'remove', reason: `PID ${owner.pid} 已結束，移除殘留的 SingletonLock。` };
}

export function isPidAlive(pid: number): boolean {
    try {
        process.kill(pid, 0);
        return true;
    } catch (e) {
        // EPERM：程序存在但不屬於目前使用者
        return (e as NodeJS.ErrnoException).code === 'EPERM';
    }
}

export class ProfileInUseError extends Error {
    constructor(profileDir: string, reason: string) {
        super(`Chrome profile 使用中：${reason} 請先關閉使用 ${profileDir} 的 Chrome 視窗（或其他 jobdeck 程序）再重試。`);
        this.name = 'ProfileInUseError';
    }
}

/**
 * 啟動 Chrome 前呼叫：殘留的鎖就清掉，使用中就丟出 ProfileInUseError。
 */
export function ensureProfileUnlocked(profileDir: string): void {
    const lockPath = path.join(profileDir, 'SingletonLock');

    if (process.platform === 'win32') {
        if (!fs.existsSync(lockPath)) return;
        try {
            fs.unlinkSync(lockPath);
            console.error('[Browser] Removed stale SingletonLock.');
        } catch (e) {
            // Windows 上 Chrome 使用中會鎖住這個檔案，刪不掉就代表使用中
            throw new ProfileInUseError(profileDir, `無法刪除 SingletonLock（${(e as Error).message}）。`);
        }
        return;
    }

    let target: string | null = null;
    try {
        target = fs.readlinkSync(lockPath);
    } catch (e) {
        const code = (e as NodeJS.ErrnoException).code;
        if (code === 'ENOENT') return;
        // 存在但不是 symlink：無法判斷，保守處理
        throw new ProfileInUseError(profileDir, `SingletonLock 無法讀取（${code}）。`);
    }

    const decision = decideLock(target, os.hostname(), isPidAlive);
    if (decision.action === 'in_use') throw new ProfileInUseError(profileDir, decision.reason);
    if (decision.action === 'remove') {
        fs.unlinkSync(lockPath);
        console.error(`[Browser] ${decision.reason}`);
    }
}
