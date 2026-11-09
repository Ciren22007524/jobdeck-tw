import { getConfig } from './config';
import type { PlatformId } from './types';

/** 抖動比例：實際間隔落在 minInterval × [1, 1 + JITTER_RATIO] */
export const JITTER_RATIO = 0.3;

/**
 * 計算下一次導航要等多久（純函式，方便測試）。
 * @param jitter 0~1 的亂數
 */
export function computeWait(lastAt: number | undefined, now: number, minIntervalMs: number, jitter: number): number {
    if (lastAt === undefined) return 0;
    const target = lastAt + minIntervalMs * (1 + JITTER_RATIO * jitter);
    return Math.max(0, Math.round(target - now));
}

const lastNavigation = new Map<PlatformId, number>();

/**
 * 每次對平台發出導航或請求前呼叫，確保同一平台兩次之間至少隔 minIntervalMs（加隨機抖動）。
 * 先登記時間再等待，所以並行呼叫也會依序排開。
 */
export async function waitForTurn(platform: PlatformId): Promise<void> {
    const { minIntervalMs } = getConfig().platforms[platform];
    const now = Date.now();
    const wait = computeWait(lastNavigation.get(platform), now, minIntervalMs, Math.random());
    lastNavigation.set(platform, now + wait);
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
}
