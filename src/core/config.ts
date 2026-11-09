import * as fs from 'fs';
import * as path from 'path';
import { z } from 'zod';
import { PLATFORM_IDS, PlatformId, isPlatformId } from './types';

export interface PlatformConfig {
    enabled: boolean;
    minIntervalMs: number;
}

export interface JobdeckConfig {
    profileDir: string;
    screenshotDir: string;
    platforms: Record<PlatformId, PlatformConfig>;
    warnings: string[];
}

export const PLATFORM_DEFAULTS: Record<PlatformId, PlatformConfig> = {
    '104': { enabled: true, minIntervalMs: 1500 },
    cake: { enabled: true, minIntervalMs: 3000 },
    yourator: { enabled: true, minIntervalMs: 3000 },
    '1111': { enabled: true, minIntervalMs: 3000 },
    linkedin: { enabled: false, minIntervalMs: 15000 },
};

/** LinkedIn 對自動化特別敏感，間隔不得低於此值 */
export const LINKEDIN_MIN_INTERVAL_FLOOR_MS = 10000;

export const REPO_ROOT = path.resolve(__dirname, '..', '..');

const FileSchema = z.object({
    profileDir: z.string().optional(),
    screenshotDir: z.string().optional(),
    platforms: z.record(z.string(), z.object({
        enabled: z.boolean().optional(),
        minIntervalMs: z.number().int().nonnegative().optional(),
    })).optional(),
});

type Env = Record<string, string | undefined>;

/**
 * 合併預設值、設定檔與環境變數（純函式，方便測試）。
 * 優先順序：環境變數 > 設定檔 > 預設值。
 * - JOBDECK_PLATFORMS=104,cake：只啟用列出的平台（LinkedIn 也必須列出才會啟用）
 * - JOBDECK_PROFILE_DIR（相容舊的 CHROME_USER_DATA_DIR）：Chrome profile 路徑
 */
export function resolveConfig(fileJson: unknown, env: Env, rootDir: string = REPO_ROOT): JobdeckConfig {
    const warnings: string[] = [];
    const parsed = FileSchema.safeParse(fileJson ?? {});
    if (!parsed.success) {
        throw new Error(`jobdeck.config.json 格式錯誤：${parsed.error.message}`);
    }
    const file = parsed.data;

    const platforms = {} as Record<PlatformId, PlatformConfig>;
    for (const id of PLATFORM_IDS) {
        platforms[id] = { ...PLATFORM_DEFAULTS[id], ...(file.platforms?.[id] ?? {}) };
    }
    for (const key of Object.keys(file.platforms ?? {})) {
        if (!isPlatformId(key)) warnings.push(`設定檔中的平台「${key}」不存在，已忽略。`);
    }

    if (env.JOBDECK_PLATFORMS !== undefined) {
        const wanted = env.JOBDECK_PLATFORMS.split(',').map(s => s.trim()).filter(Boolean);
        for (const w of wanted) {
            if (!isPlatformId(w)) warnings.push(`JOBDECK_PLATFORMS 中的平台「${w}」不存在，已忽略。`);
        }
        for (const id of PLATFORM_IDS) platforms[id].enabled = wanted.includes(id);
    }

    if (platforms.linkedin.minIntervalMs < LINKEDIN_MIN_INTERVAL_FLOOR_MS) {
        warnings.push(`LinkedIn 導航間隔不可低於 ${LINKEDIN_MIN_INTERVAL_FLOOR_MS} ms，已調整。`);
        platforms.linkedin.minIntervalMs = LINKEDIN_MIN_INTERVAL_FLOOR_MS;
    }

    const resolveDir = (p: string) => path.isAbsolute(p) ? p : path.join(rootDir, p);
    return {
        profileDir: resolveDir(env.JOBDECK_PROFILE_DIR || env.CHROME_USER_DATA_DIR || file.profileDir || '.chrome-profile'),
        screenshotDir: resolveDir(file.screenshotDir || '.screenshots'),
        platforms,
        warnings,
    };
}

let cached: JobdeckConfig | null = null;

/** 讀 jobdeck.config.json（或 JOBDECK_CONFIG 指定的檔案）；沒有檔案就用預設值 */
export function getConfig(): JobdeckConfig {
    if (cached) return cached;
    const configPath = process.env.JOBDECK_CONFIG
        ? path.resolve(process.env.JOBDECK_CONFIG)
        : path.join(REPO_ROOT, 'jobdeck.config.json');

    let fileJson: unknown = {};
    if (fs.existsSync(configPath)) {
        try {
            fileJson = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        } catch (e) {
            throw new Error(`無法解析 ${configPath}：${(e as Error).message}`);
        }
    } else if (process.env.JOBDECK_CONFIG) {
        throw new Error(`找不到 JOBDECK_CONFIG 指定的設定檔：${configPath}`);
    }

    cached = resolveConfig(fileJson, process.env);
    for (const w of cached.warnings) console.error(`[Config] ${w}`);
    return cached;
}
