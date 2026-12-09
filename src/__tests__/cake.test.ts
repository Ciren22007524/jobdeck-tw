import {
    cakeHtmlToText, cakeJobUrl, cakeLoggedIn, formatCakeSalary, parseCakeJob, parseCakeJobUrl, parseCakeSearch,
} from '../platforms/cake/parse';
import { buildCakeSearchUrl } from '../platforms/cake';

function assert(condition: boolean, message: string) {
    if (!condition) throw new Error(`❌ Assertion Failed: ${message}`);
}

// 依 2026-12-01 真實頁面的 __NEXT_DATA__ 結構手寫的精簡 fixture（公司與職缺皆為虛構）
const searchFixture = {
    props: {
        pageProps: {
            initialState: {
                auth: { kickoff: { user: null } },
                jobSearch: {
                    activeFilterKey: '{"filters":{},"query":"java"}',
                    search: { query: 'java', page: 2, filters: {} },
                    viewsByFilterKey: {
                        '{"filters":{},"query":"java"}': {
                            pageMap: { '2': ['cake:backend-engineer', 'cake:intern-x', 'cake:missing-entity'] },
                            pagination: { current_page: 2, total_pages: 50, per_page: 10, total_entries: 500 },
                        },
                    },
                    entityByPathId: {
                        'cake:backend-engineer': {
                            path: 'backend-engineer',
                            title: 'Java 後端工程師',
                            description: '負責 API 開發',
                            locations: ['中山區, 台北市, 台灣'],
                            salary: { min: '900000', max: '1200000', currency: 'TWD', type: 'per_year' },
                            jobType: 'full_time',
                            seniorityLevel: 'mid_senior_level',
                            page: { path: 'example-co', name: '範例科技股份有限公司' },
                            contentUpdatedAt: '2026-11-30T00:00:00Z',
                        },
                        'cake:intern-x': {
                            path: 'intern-x',
                            title: '實習生',
                            description: '',
                            locations: ['新竹市, 台灣', '台北市, 台灣'],
                            salary: { min: null, max: null, currency: 'TWD', type: 'per_month' },
                            jobType: 'internship',
                            page: { path: 'another-co', name: '另一家公司' },
                        },
                    },
                },
            },
        },
    },
};

const jobFixture = {
    props: {
        pageProps: {
            unavailable: false,
            company: { name: '範例科技股份有限公司', path: 'example-co' },
            job: {
                path: 'backend-engineer',
                title: 'Java 後端工程師',
                job_type: 'full_time',
                seniority_level: 'mid_senior_level',
                min_work_exp_year: 3,
                locations: [{ full_name: '中山區, 台北市, 台灣' }],
                remote: 'optional_remote_work',
                number_of_openings: 2,
                salary_min: '60000.00',
                salary_max: '90000.00',
                salary_currency: 'TWD',
                salary_type: 'per_month',
                hide_salary_completely: false,
                description: '<p><strong>【工作內容】</strong></p>\n<ul><li>設計 API</li>\n<li>維護系統</li></ul>',
                requirements: '<p>熟悉 Java &amp; Spring<br>三年以上經驗</p>',
                job_questions: [{ id: 1 }],
                content_updated_at: '2026-11-30T00:00:00Z',
            },
            initialState: { auth: { kickoff: { user: null } } },
        },
    },
};

async function runTests() {
    console.log("🏃 Running Cake Parser Tests...");

    // --- 網址 ---
    assert(buildCakeSearchUrl({ keyword: 'Java', page: 2 }) === 'https://www.cake.me/jobs/Java?page=2', "Search URL is /jobs/<keyword>?page=N");
    assert(cakeJobUrl('example-co', 'backend-engineer') === 'https://www.cake.me/companies/example-co/jobs/backend-engineer', "Job URL from company and job path");
    const ids = parseCakeJobUrl('https://www.cake.me/companies/example-co/jobs/backend-engineer?ref=x');
    assert(ids?.companyPath === 'example-co' && ids?.jobPath === 'backend-engineer', "Job URL parses, ignoring query");
    assert(parseCakeJobUrl('https://www.cake.me/companies/example-co') === null, "Company page is not a job URL");
    assert(parseCakeJobUrl('not a url') === null, "Invalid URL is not a job URL");

    // --- 薪資 ---
    assert(formatCakeSalary({ min: '900000', max: '1200000', currency: 'TWD', type: 'per_year' }) === '年薪 TWD 900,000 ~ 1,200,000', "Salary range");
    assert(formatCakeSalary({ min: '50000', max: '50000', currency: 'TWD', type: 'per_month' }) === '月薪 TWD 50,000', "Equal min and max show one number");
    assert(formatCakeSalary({ min: '200', max: null, currency: 'TWD', type: 'per_hour' }) === '時薪 TWD 200 以上', "Only min");
    assert(formatCakeSalary({ min: null, max: null, currency: 'TWD', type: 'per_month' }) === '薪資面議', "No numbers means negotiable");
    assert(formatCakeSalary({ min: '0', max: '0', currency: null, type: 'per_month' }) === '薪資面議', "Zero means negotiable");
    assert(formatCakeSalary({ min: '1', max: '2', hidden: true }) === '薪資未公開', "Hidden salary");

    // --- HTML 轉文字 ---
    assert(cakeHtmlToText('<p><strong>標題</strong></p>\n<ul><li>一</li>\n<li>二</li></ul><p>A&amp;B<br>下一行</p>') === '標題\n- 一\n- 二\nA&B\n下一行', "HTML to text keeps lists and line breaks");
    assert(cakeHtmlToText(null) === '', "Null HTML is empty text");

    // --- 搜尋頁 ---
    const page = parseCakeSearch(searchFixture);
    assert(page.total === 500 && page.totalPages === 50, "Pagination totals");
    assert(page.results.length === 2, "Uses the requested page; ids without an entity are skipped");
    const first = page.results[0];
    assert(first.id === 'example-co/backend-engineer' && first.company === '範例科技股份有限公司', "Summary id and company");
    assert(first.url === 'https://www.cake.me/companies/example-co/jobs/backend-engineer', "Summary URL");
    assert(first.salary === '年薪 TWD 900,000 ~ 1,200,000' && first.location === '中山區, 台北市, 台灣', "Summary salary and location");
    assert(page.results[1].location === '新竹市, 台灣、台北市, 台灣', "Multiple locations are joined");
    assert(first.summary === '負責 API 開發', "Short description is kept as summary");
    const longFixture = JSON.parse(JSON.stringify(searchFixture));
    longFixture.props.pageProps.initialState.jobSearch.entityByPathId['cake:backend-engineer'].description = '很長的職缺內容。'.repeat(100);
    const longSummary = parseCakeSearch(longFixture).results[0].summary!;
    assert(longSummary.length === 301 && longSummary.endsWith('…'), "Full job description is cut to a 300-char summary");
    let threw = false;
    try { parseCakeSearch({ props: { pageProps: {} } }); } catch { threw = true; }
    assert(threw, "Unexpected structure must throw instead of returning an empty list");

    // --- 職缺頁 ---
    const url = 'https://www.cake.me/companies/example-co/jobs/backend-engineer';
    const job = parseCakeJob(jobFixture, url);
    assert(job !== null && job.title === 'Java 後端工程師' && job.company === '範例科技股份有限公司', "Job title and company");
    assert(job!.salary === '月薪 TWD 60,000 ~ 90,000', "Job salary");
    assert(job!.description === '【工作內容】\n- 設計 API\n- 維護系統', "Job description as text");
    assert(job!.extra?.requirements === '熟悉 Java & Spring\n三年以上經驗', "Requirements as text");
    assert(job!.extra?.applicationQuestions === 1, "Application questions are counted");
    assert(job!.isApplied === null, "Applied state is unknown, not false");
    assert(parseCakeJob({ props: { pageProps: { job: null, company: null } } }, url) === null, "Missing job returns null");

    // --- 登入狀態 ---
    assert(cakeLoggedIn(jobFixture) === false, "kickoff.user null means logged out");
    assert(cakeLoggedIn({ props: { pageProps: { initialState: { auth: { kickoff: { user: { id: 1 } } } } } } }) === true, "A user object means logged in");
    assert(cakeLoggedIn({}) === null, "Unknown structure means unknown");

    console.log("✅ Cake Parser Tests Passed!");
}

runTests().catch(err => {
    console.error(err);
    process.exit(1);
});
