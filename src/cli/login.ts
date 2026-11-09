// 改寫自 YuJunWang/104-job-hunter-mcp@97af91c 的 src/login.ts（ISC，見 NOTICE）
import * as readline from 'readline/promises';
import { closeBrowser, getPlatformPage, navigate } from '../core/browser';
import { getConfig } from '../core/config';
import { enabledPlatforms, getPlatform } from '../core/registry';
import { PLATFORM_IDS, Platform, isPlatformId } from '../core/types';

/**
 * 用法：npm run login -- 104 cake
 * 依序在共用的 Chrome profile 開啟各平台登入頁，使用者自己登入後按 Enter。
 * 不帶參數時登入所有已啟用的平台。帳號密碼只在瀏覽器裡輸入，程式不會讀取。
 */
function parseArgs(argv: string[]): Platform[] {
    if (argv.length === 0) return enabledPlatforms();
    const unknown = argv.filter(a => !isPlatformId(a));
    if (unknown.length) {
        console.error(`不認識的平台：${unknown.join('、')}。可用：${PLATFORM_IDS.join('、')}`);
        process.exit(2);
    }
    return Array.from(new Set(argv)).filter(isPlatformId).map(getPlatform);
}

async function main() {
    const platforms = parseArgs(process.argv.slice(2));
    if (platforms.length === 0) {
        console.log('沒有已啟用的平台。可在參數指定，例如：npm run login -- 104');
        return;
    }

    const cfg = getConfig();
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    console.log(`Chrome profile：${cfg.profileDir}`);

    try {
        for (const p of platforms) {
            if (!cfg.platforms[p.id].enabled) {
                console.log(`\n（${p.name} 目前未啟用；登入後仍需在 jobdeck.config.json 啟用才會被 MCP 使用）`);
            }
            console.log(`\n▶ ${p.name}：正在開啟登入頁 ${p.loginUrl}`);
            const page = await getPlatformPage(p.id);
            await navigate(p.id, page, p.loginUrl);
            await page.bringToFront().catch(() => {});
            await rl.question(`請在瀏覽器視窗登入 ${p.name}，完成後回到這裡按 Enter… `);

            const status = await p.checkSession().catch(e => ({ loggedIn: null, message: (e as Error).message }));
            const badge = status.loggedIn === true ? '✅' : status.loggedIn === false ? '❌' : '❔';
            console.log(`${badge} ${status.message}`);
        }
    } finally {
        rl.close();
        await closeBrowser();
    }
    console.log('\n完成。登入狀態保存在 Chrome profile 中，之後不需要重新登入（直到平台讓登入失效）。');
}

main().catch(async (e) => {
    console.error(e);
    await closeBrowser();
    process.exit(1);
});
