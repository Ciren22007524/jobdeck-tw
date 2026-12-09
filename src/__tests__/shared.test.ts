import { htmlToText, formatSalaryRange, truncateText } from '../platforms/shared/text';
import { matchesLocation, splitLocations } from '../platforms/shared/filters';
import { ApplyFlow, FinalSubmitBlockedError, isFinalSubmitText } from '../platforms/shared/apply';
import { findJobPosting, formatJobPostingSalary, jobPostingToDetail } from '../platforms/shared/jobPosting';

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

    // --- 摘要截斷 ---
    assert(truncateText('a\n\n b') === 'a b', "Whitespace collapses to one line");
    assert(truncateText('x'.repeat(301)) === 'x'.repeat(300) + '…', "Long text is cut at 300 chars");
    assert(truncateText('x'.repeat(300)) === 'x'.repeat(300), "300 chars is kept");
    assert(truncateText(null) === '', "Missing text is empty");

    // --- 地點過濾 ---
    assert(splitLocations('台北、新北市, 台中').join(',') === '臺北,新北,臺中', "Split and normalize locations");
    assert(matchesLocation('西屯區, 台中市, 台灣', '台中'), "台中 matches 台中市 address");
    assert(matchesLocation('臺中市', '台中市'), "台 and 臺 are the same");
    assert(matchesLocation('新竹市, 台灣', '台北、新竹'), "Any of several locations");
    assert(!matchesLocation('Maple Grove, Minnesota, United States', '台中'), "Overseas job is filtered out");
    assert(matchesLocation('任何地方', '  '), "Empty condition keeps everything");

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

    // --- schema.org JobPosting（結構同 2026-12-01 Cake 職缺頁，內容為虛構）---
    const jp = {
        '@context': 'https://schema.org', '@type': 'JobPosting',
        title: '後端工程師',
        description: '<p>負責 API</p><ul><li>Node.js</li></ul>',
        datePosted: '2026-11-01T00:00:00Z',
        validThrough: '2026-12-31T00:00:00Z',
        employmentType: 'FULL_TIME',
        hiringOrganization: { '@type': 'Organization', name: '範例科技' },
        jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', streetAddress: '中山區, 台北市, 台灣', addressRegion: '台北市', addressCountry: 'TW' } },
        baseSalary: { '@type': 'MonetaryAmount', currency: 'TWD', value: { '@type': 'QuantitativeValue', value: 1000000, unitText: 'YEAR' } },
    };
    const breadcrumb = { '@type': 'BreadcrumbList', itemListElement: [] };
    assert(findJobPosting([breadcrumb, jp]) === jp, "Finds the JobPosting among other blocks");
    assert(findJobPosting([{ '@graph': [breadcrumb, jp] }]) === jp, "Finds a JobPosting inside @graph");
    assert(findJobPosting([[breadcrumb, { ...jp, '@type': ['JobPosting', 'Thing'] }]])?.title === '後端工程師', "Array blocks and array @type");
    assert(findJobPosting([breadcrumb]) === null, "No JobPosting returns null");

    const detail = jobPostingToDetail(jp, 'cake', 'https://example.com/j', new Date('2026-12-01T00:00:00Z'));
    assert(detail.title === '後端工程師' && detail.company === '範例科技', "Title and company");
    assert(detail.salary === '年薪 TWD 1,000,000', "Single salary value with unit");
    assert(detail.location === '中山區, 台北市, 台灣', "Location from streetAddress");
    assert(detail.description === '負責 API\n- Node.js', "Description as text");
    assert(detail.isApplied === null, "Public data never says whether you applied");
    assert(detail.extra?.expired === false, "Not expired before validThrough");
    assert(jobPostingToDetail(jp, 'cake', 'u', new Date('2027-01-01T00:00:00Z')).extra?.expired === true, "Expired after validThrough");
    assert(jobPostingToDetail({ ...jp, validThrough: undefined }, 'cake', 'u').extra?.expired === null, "No validThrough means unknown");

    assert(formatJobPostingSalary({ currency: 'TWD', value: { minValue: 40000, maxValue: 60000, unitText: 'MONTH' } }) === '月薪 TWD 40,000 ~ 60,000', "Min and max salary");
    assert(formatJobPostingSalary(undefined) === '薪資面議', "No baseSalary is negotiable");
    const remote = jobPostingToDetail({ ...jp, jobLocation: undefined, jobLocationType: 'TELECOMMUTE' }, 'cake', 'u');
    assert(remote.location === '遠端' && remote.extra?.remote === true, "Telecommute jobs are remote");

    console.log("✅ Shared Helper Tests Passed!");
}

runTests().catch(err => {
    console.error(err);
    process.exit(1);
});
