import { htmlToText, formatSalaryRange } from '../platforms/shared/text';
import { ApplyFlow, FinalSubmitBlockedError, isFinalSubmitText } from '../platforms/shared/apply';

function assert(condition: boolean, message: string) {
    if (!condition) throw new Error(`❌ Assertion Failed: ${message}`);
}

async function runTests() {
    console.log("🏃 Running Shared Helper Tests...");

    // --- HTML 轉文字 ---
    assert(htmlToText('<p><strong>標題</strong></p>\n<ul><li>一</li>\n<li>二</li></ul><p>A&amp;B<br>下一行</p>') === '標題\n- 一\n- 二\nA&B\n下一行', "Lists, paragraphs and entities");
    assert(htmlToText(undefined) === '', "Missing HTML is empty");

    // --- 薪資 ---
    assert(formatSalaryRange({ min: 40000, max: 60000, currency: 'TWD', periodLabel: '月薪' }) === '月薪 TWD 40,000 ~ 60,000', "Range");
    assert(formatSalaryRange({ min: '0', max: null }) === '薪資面議', "No usable numbers");
    assert(formatSalaryRange({ max: 80000, periodLabel: '月薪' }) === '月薪 最高 80,000', "Only max");
    assert(formatSalaryRange({ min: 1, hidden: true }) === '薪資未公開', "Hidden");

    // --- 送出按鈕防護：開啟應徵視窗的按鈕可以按，最後送出不行 ---
    for (const opener of ['我要應徵', '應徵', '立即應徵', 'Apply', 'Easy Apply', 'Apply now', '主動應徵']) {
        assert(!isFinalSubmitText(opener), `Opener "${opener}" must be clickable`);
    }
    for (const finalText of ['送出', '確認送出', '送出應徵', '確認應徵', '確定投遞', '投遞履歷', 'Submit', 'Submit application', 'Send application', ' 提 交 ']) {
        assert(isFinalSubmitText(finalText), `Final submit "${finalText}" must be blocked`);
    }
    assert(!isFinalSubmitText(''), "Empty text is not a submit button");

    // --- 代填流程結果 ---
    const flow = new ApplyFlow('cake', { open_page: '開啟職缺頁', click_apply: '點擊應徵' });
    flow.enter('open_page');
    flow.warn('找不到推薦信欄位');
    const ready = flow.ready('已代填', { screenshotPath: '/tmp/x.png', details: { a: 1 } });
    assert(ready.status === 'ready' && ready.platform === 'cake' && ready.screenshotPath === '/tmp/x.png', "Ready result");
    assert(ready.warnings?.length === 1 && (ready.details as any).a === 1, "Ready keeps warnings and details");

    flow.enter('click_apply');
    const failed = flow.fail(new Error('timeout'));
    assert(failed.status === 'error' && failed.failedStep === 'click_apply', "Failure records the step");
    assert(failed.message === '代填應徵在「點擊應徵」這一步失敗：timeout', "Failure message names the step");

    const blocked = flow.fail(new FinalSubmitBlockedError('送出應徵'));
    assert(blocked.status === 'needs_human' && blocked.failedStep === undefined, "A blocked submit is handed to a human, not an error");

    const stopped = new ApplyFlow('cake', { s: 's' }).stop('already_applied', '已應徵');
    assert(stopped.status === 'already_applied' && stopped.warnings === undefined, "Stop without warnings");

    console.log("✅ Shared Helper Tests Passed!");
}

runTests().catch(err => {
    console.error(err);
    process.exit(1);
});
