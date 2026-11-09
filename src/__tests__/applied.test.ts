import { appliedStateFromButtonText, decideAppliedState, isJobDetailApiUrl } from '../platforms/job104/utils/applied';

function assert(condition: boolean, message: string) {
    if (!condition) throw new Error(`❌ Assertion Failed: ${message}`);
}

async function runTests() {
    console.log("🏃 Running Already-Applied Detection Tests...");

    // API 優先
    assert(decideAppliedState(true, "我要應徵") === 'applied', "API isApplied=true wins over button text");
    assert(decideAppliedState(false, "已應徵") === 'not_applied', "API isApplied=false wins over button text");

    // 沒有 API 結果時只看按鈕文字
    assert(decideAppliedState(null, "已應徵") === 'applied', "Button saying 已應徵 means applied");
    assert(decideAppliedState(null, " 已投遞 ") === 'applied', "已投遞 also means applied");
    assert(decideAppliedState(null, "我要應徵") === 'not_applied', "我要應徵 means not applied");
    assert(decideAppliedState(null, null) === 'unknown', "No button, no API: unknown");
    assert(appliedStateFromButtonText("收藏") === 'unknown', "Unrelated button text is unknown");

    // 職缺 API 網址比對
    assert(isJobDetailApiUrl("https://www.104.com.tw/job/ajax/content/7bsyk", "7bsyk"), "ajax/content endpoint");
    assert(isJobDetailApiUrl("https://www.104.com.tw/api/jobs/7bsyk?x=1", "7bsyk"), "api/jobs endpoint with query");
    assert(!isJobDetailApiUrl("https://www.104.com.tw/api/jobs/7bsyk/similar", "7bsyk"), "Sub-resources are not the detail API");
    assert(!isJobDetailApiUrl("https://www.104.com.tw/api/jobs/7bsyk2", "7bsyk"), "Other job ids must not match");

    console.log("✅ Already-Applied Detection Tests Passed!");
}

runTests().catch(err => {
    console.error(err);
    process.exit(1);
});
