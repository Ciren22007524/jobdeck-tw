import { openDedicatedPage, navigate } from '../../../core/browser';
import { z } from 'zod';
import * as path from 'path';
import { extractJobId } from '../utils/url';
import { decideAppliedState, isJobDetailApiUrl } from '../utils/applied';
import { fetchIn104 } from '../http';

export const ApplyArgsSchema = z.object({
    job_url: z.string().url().describe("104 職缺頁面網址"),
    template_title: z.string().optional().describe("選填。指定選用 104 帳號內的推薦信範本名稱（例如 '系統預設'、'自訂推薦信1' 等）。"),
    cover_letter_text: z.string().optional().describe("選填。自傳或給公司的求職信內容。若提供則會填入並覆蓋推薦信文字框。"),
    dry_run: z.boolean().optional().default(false).describe("Dry run 模式：走完所有步驟但不點送出，並截圖回傳。預設為 false。")
});

export type ApplyArgs = z.infer<typeof ApplyArgsSchema>;

export async function prepareApplication(args: ApplyArgs) {
    const { job_url, template_title, cover_letter_text, dry_run = false } = args;
    // 代填應徵開專用分頁：之後呼叫其他工具不會把這個分頁導航走，應徵視窗會留著給人確認
    const page = await openDedicatedPage();
    await page.bringToFront().catch(() => {});
    const closeTab = () => page.close().catch(() => {});

    const jobId = extractJobId(job_url);
    let apiIsApplied: boolean | null = null;

    // 以 104 後端職缺 API 的 isApplied 為準：頁面載入時會呼叫，攔截下來
    const apiHandler = async (response: any) => {
        if (jobId && isJobDetailApiUrl(response.url(), jobId)) {
            page.off('response', apiHandler);
            try {
                const json = await response.json();
                if (typeof json?.data?.header?.isApplied === 'boolean') {
                    apiIsApplied = json.data.header.isApplied;
                    console.error(`[Apply] Intercepted 104 Job Detail API: isApplied = ${apiIsApplied}`);
                }
            } catch {}
        }
    };
    page.on('response', apiHandler);

    console.error(`[Apply] Navigating to ${job_url} (dry_run=${dry_run})`);
    await navigate('104', page, job_url, { waitUntil: 'domcontentloaded' });
    
    // 短暫等待讓非同步 API 回應或 DOM 初次渲染完成
    await page.waitForTimeout(1000);
    page.off('response', apiHandler);
    
    try {
        // 沒攔截到 API 回應時，在同一分頁主動查一次
        if (apiIsApplied === null && jobId) {
            const res = await fetchIn104(`https://www.104.com.tw/job/ajax/content/${jobId}`, {}, page).catch(() => null);
            const flag = res?.json?.data?.header?.isApplied;
            if (typeof flag === 'boolean') apiIsApplied = flag;
        }

        // 等待應徵按鈕出現（未應徵時是「我要應徵」，已應徵時按鈕文字會變成「已應徵」）
        const applyBtnLocator = page.locator('.apply-button__button, button:has-text("應徵")').first();
        const buttonVisible = await applyBtnLocator.waitFor({ state: 'visible', timeout: 8000 }).then(() => true, () => false);
        const buttonText = buttonVisible ? await applyBtnLocator.innerText().catch(() => null) : null;

        const appliedState = decideAppliedState(apiIsApplied, buttonText);
        if (appliedState === 'applied') {
            console.error(`[Apply] Already applied (api=${apiIsApplied}, button=${JSON.stringify(buttonText)}).`);
            await closeTab();
            return {
                status: "already_applied",
                message: apiIsApplied === true
                    ? "您先前已應徵過此職缺（104 後端紀錄），無需重複應徵。"
                    : "應徵按鈕顯示已應徵，無需重複應徵。"
            };
        }

        if (!buttonVisible) {
            const bodyText = await page.textContent('body').catch(() => "") || "";
            if (bodyText.includes("職缺已結束") || bodyText.includes("停止招募") || bodyText.includes("職缺已下架")) {
                await closeTab();
                return {
                    status: "job_closed",
                    message: "此職缺目前已結束招募或已下架。"
                };
            }
            throw new Error('找不到應徵按鈕');
        }

        await applyBtnLocator.click();
        console.error(`[Apply] Clicked '我要應徵' button.`);
        
        // 等待應徵視窗跳出
        await new Promise(r => setTimeout(r, 2500));

        let selectedTemplate: string | null = null;

        // 若有指定推薦信範本名稱，透過 Playwright 原生點擊切換
        if (template_title) {
            try {
                // 104 應徵視窗自我推薦信的容器為 .apply-msg，觸發下拉框為 .apply-msg .form-control
                const letterDropdown = page.locator('.apply-msg .form-control, .apply-msg .text-region').first();
                if (await letterDropdown.waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false)) {
                    await letterDropdown.click();
                    await page.waitForTimeout(600);

                    const targetOption = page.locator('.apply-msg .multiselect__option').filter({ hasText: template_title }).first();
                    if (await targetOption.waitFor({ state: 'visible', timeout: 3000 }).then(() => true, () => false)) {
                        selectedTemplate = (await targetOption.textContent())?.trim() || template_title;
                        await targetOption.click();
                        console.error(`[Apply] Successfully selected template: ${selectedTemplate}`);
                        // 等待 104 前端非同步填入該範本內容
                        await page.waitForTimeout(1200);
                    } else {
                        console.error(`[Apply] Option '${template_title}' not found in dropdown.`);
                        await letterDropdown.click().catch(() => {});
                    }
                }
            } catch (e) {
                console.error(`[Apply] Failed to select template '${template_title}':`, (e as Error).message);
            }
        }

        // 填入自訂推薦信內容（若有提供）
        let coverLetterFilled = false;
        if (cover_letter_text) {
            try {
                // 精確定位應徵彈窗中可見的推薦信輸入框，避開頁面隱藏的非相關 textarea
                const textareaLocator = page.locator('.apply-popup textarea, .apply-msg textarea, textarea.form-control:visible').first();
                await textareaLocator.waitFor({ state: 'visible', timeout: 5000 });
                await textareaLocator.click();
                // 使用 Playwright 原生 fill，會自動觸發完整的鍵盤與 Vue v-model 雙向綁定事件
                await textareaLocator.fill(cover_letter_text);
                await textareaLocator.dispatchEvent('input').catch(() => {});
                await textareaLocator.dispatchEvent('change').catch(() => {});

                // 驗證是否成功填入
                const currentVal = await textareaLocator.inputValue().catch(() => "");
                if (currentVal.length > 0) {
                    coverLetterFilled = true;
                    console.error(`[Apply] Filled cover letter text successfully (${currentVal.length} chars).`);
                }
            } catch (e) {
                console.error(`[Apply] Could not fill cover letter textarea:`, (e as Error).message);
            }
        }

        // --- Human-in-the-loop 安全邊界 ---
        // 無論如何，絕對不點擊最終送出按鈕
        // dry_run 模式：截圖後直接回傳，不做任何額外操作
        let screenshotPath: string | undefined;
        if (dry_run) {
            const screenshotDir = path.resolve(__dirname, '../../../../.screenshots');
            const timestamp = Date.now();
            screenshotPath = path.join(screenshotDir, `apply_dry_run_${timestamp}.png`);
            
            // 建立截圖目錄（若不存在）
            const fs = await import('fs');
            if (!fs.existsSync(screenshotDir)) {
                fs.mkdirSync(screenshotDir, { recursive: true });
            }
            
            await page.screenshot({ path: screenshotPath, fullPage: false });
            console.error(`[Apply] [DRY RUN] Screenshot saved to ${screenshotPath}`);
        }

        return { 
            status: "ready",
            dry_run,
            message: dry_run
                ? `【DRY RUN 完成】已模擬完整應徵流程，截圖已儲存。此模式下不會送出任何應徵。`
                : `【Human-in-the-loop】已點擊應徵按鈕並開啟投遞視窗。基於安全邊界，Agent 不會自動送出，請人類確認畫面後親自點擊最終送出按鈕！`,
            selected_template: selectedTemplate || (template_title ? `未找到 '${template_title}'，維持預設` : '使用 104 預設範本'),
            cover_letter_filled: coverLetterFilled,
            provided_cover_letter: cover_letter_text || "使用範本內文（未覆蓋自訂文字）",
            screenshot_path: screenshotPath || null,
        };
        
    } catch (e) {
        console.error(e);
        // 失敗時保留分頁讓人看到停在哪個畫面
        return { 
            status: "error", 
            error: `無法點擊「我要應徵」按鈕。可能原因：1) 已經應徵過此職缺 2) 需要先登入 3) 頁面結構已更新。錯誤：${(e as Error).message}` 
        };
    }
}
