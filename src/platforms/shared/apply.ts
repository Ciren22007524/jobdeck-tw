import * as fs from 'fs';
import * as path from 'path';
import type { Page } from 'playwright';
import { getConfig } from '../../core/config';
import type { PlatformId } from '../../core/types';

/** 代填完成後截圖到設定的截圖目錄，回傳檔案路徑 */
export async function saveScreenshot(page: Page, platform: PlatformId): Promise<string> {
    const { screenshotDir } = getConfig();
    fs.mkdirSync(screenshotDir, { recursive: true });
    const file = path.join(screenshotDir, `${platform}_apply_${Date.now()}.png`);
    await page.screenshot({ path: file, fullPage: false });
    return file;
}
