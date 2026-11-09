import { getConfig } from './config';
import { Platform, PlatformId } from './types';
import { job104 } from '../platforms/job104';
import { cake } from '../platforms/cake';
import { yourator } from '../platforms/yourator';
import { job1111 } from '../platforms/job1111';
import { linkedin } from '../platforms/linkedin';

export const ALL_PLATFORMS: readonly Platform[] = [job104, cake, yourator, job1111, linkedin];

export function getPlatform(id: PlatformId): Platform {
    const p = ALL_PLATFORMS.find(p => p.id === id);
    if (!p) throw new Error(`未知的平台：${id}`);
    return p;
}

/** 依網址的 hostname 找出所屬平台；找不到回傳 null */
export function findPlatformByUrl(url: string): Platform | null {
    return ALL_PLATFORMS.find(p => p.ownsUrl(url)) ?? null;
}

export function isEnabled(id: PlatformId): boolean {
    return getConfig().platforms[id].enabled;
}

export function enabledPlatforms(): Platform[] {
    return ALL_PLATFORMS.filter(p => isEnabled(p.id));
}
