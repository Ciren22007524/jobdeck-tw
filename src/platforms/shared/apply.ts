import * as fs from 'fs';
import * as path from 'path';
import type { Locator, Page } from 'playwright';
import { getConfig } from '../../core/config';
import type { PlatformId, PrepareResult, PrepareStatus } from '../../core/types';

/** 代填完成後截圖到設定的截圖目錄，回傳檔案路徑 */
export async function saveScreenshot(page: Page, platform: PlatformId): Promise<string> {
    const { screenshotDir } = getConfig();
    fs.mkdirSync(screenshotDir, { recursive: true });
    const file = path.join(screenshotDir, `${platform}_apply_${Date.now()}.png`);
    await page.screenshot({ path: file, fullPage: false });
    return file;
}

// ───────────── 絕不送出的安全網 ─────────────

/**
 * 看起來像「最後送出」的按鈕文字。代填流程只會按「我要應徵」「Apply」這類開啟應徵視窗的按鈕，
 * 文字含這些字的按鈕一律拒絕點擊。寧可誤擋（流程停下交給人），也不可誤按。
 */
export const FINAL_SUBMIT_WORDS = [
    '送出', '確認應徵', '確定應徵', '確認投遞', '確定投遞', '投遞履歷', '寄出', '提交',
    'submit', 'sendapplication', 'confirmapplication',
] as const;

export function isFinalSubmitText(text: string | null | undefined): boolean {
    const t = (text || '').replace(/\s+/g, '').toLowerCase();
    if (!t) return false;
    return FINAL_SUBMIT_WORDS.some(w => t.includes(w));
}

export class FinalSubmitBlockedError extends Error {
    constructor(text: string) {
        super(`已拒絕點擊「${text.trim()}」：這看起來是最後的送出按鈕，送出必須由你自己按。`);
        this.name = 'FinalSubmitBlockedError';
    }
}

/**
 * 代填流程中所有點擊都應該走這裡：先讀按鈕的文字（含 value 與 aria-label），
 * 像送出按鈕就丟出 FinalSubmitBlockedError，不點。
 */
export async function safeClick(locator: Locator): Promise<void> {
    const [inner, value, aria] = await Promise.all([
        locator.innerText().catch(() => ''),
        locator.getAttribute('value').catch(() => null),
        locator.getAttribute('aria-label').catch(() => null),
    ]);
    for (const text of [inner, value, aria]) {
        if (isFinalSubmitText(text)) throw new FinalSubmitBlockedError(text as string);
    }
    await locator.click();
}

// ───────────── 代填流程的步驟與結果 ─────────────

/**
 * 記錄代填走到哪一步、累積警告，並產生統一格式的 PrepareResult。
 * 用法：
 *   const flow = new ApplyFlow('cake', { open_page: '開啟職缺頁', click_apply: '點擊應徵' });
 *   flow.enter('open_page'); ...
 *   return flow.ready('已代填…');        // 或 flow.stop('needs_human', '…')、catch 裡 flow.fail(e)
 */
export class ApplyFlow<S extends string> {
    private current: S | null = null;
    readonly warnings: string[] = [];

    constructor(readonly platform: PlatformId, readonly steps: Record<S, string>) {}

    enter(step: S): void {
        this.current = step;
    }

    get step(): S | null {
        return this.current;
    }

    warn(message: string): void {
        this.warnings.push(message);
    }

    private base(status: PrepareStatus, message: string, details?: Record<string, unknown>): PrepareResult {
        return {
            platform: this.platform,
            status,
            message,
            ...(this.warnings.length ? { warnings: [...this.warnings] } : {}),
            ...(details ? { details } : {}),
        };
    }

    /** 已代填完成，停在畫面上等人確認送出 */
    ready(message: string, opts: { screenshotPath?: string | null; details?: Record<string, unknown> } = {}): PrepareResult {
        return { ...this.base('ready', message, opts.details), screenshotPath: opts.screenshotPath ?? null };
    }

    /** 不需要或不能繼續代填（已應徵、職缺關閉、未登入、需要人處理） */
    stop(status: Exclude<PrepareStatus, 'ready' | 'error'>, message: string, details?: Record<string, unknown>): PrepareResult {
        return this.base(status, message, details);
    }

    /** 失敗：回報停在哪一步。擋下送出按鈕不算失敗，回 needs_human */
    fail(error: unknown): PrepareResult {
        if (error instanceof FinalSubmitBlockedError) {
            return this.stop('needs_human', error.message);
        }
        const label = this.current ? this.steps[this.current] : '開始之前';
        const msg = error instanceof Error ? error.message : String(error);
        return {
            ...this.base('error', `代填應徵在「${label}」這一步失敗：${msg}`),
            ...(this.current ? { failedStep: this.current } : {}),
        };
    }
}
