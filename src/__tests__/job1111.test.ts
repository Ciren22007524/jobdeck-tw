import { unflattenNuxtData } from '../platforms/shared/nuxtData';
import {
    build1111Search, cityCodes1111, loggedIn1111, parse1111Job, parse1111JobUrl, parse1111Search,
} from '../platforms/job1111/parse';

function assert(condition: boolean, message: string) {
    if (!condition) throw new Error(`❌ Assertion Failed: ${message}`);
}

// 依 2026-12-09 真實頁面還原後的資料精簡（只留用到的欄位）
const searchNuxt = {
    data: {
        user: null,
        apiJob: {
            result: {
                pagination: { page: 1, limit: 30, totalCount: 83, totalPage: 3 },
                hits: [
                    {
                        jobId: 132478882, title: 'MES系統專員', companyName: '鴻達錩精密五金有限公司',
                        salary: '月薪 50,000元以上', workCity: { id: 100912, name: '台中市大里區' },
                        description: '1.協助MES系統導入、設定及日常維護。\n2.生產計畫排程與進度追蹤。',
                        updateAt: '2026/12/05 00:10:00', industry: { id: 1, name: '通用機械設備製造修配' },
                        recruitCountString: '1 ~ 5 人應徵', isTop: false,
                    },
                    {
                        jobId: 999, title: '置頂廣告職缺', companyName: '某公司', salary: '面議',
                        workCity: { name: '彰化縣彰化市' }, description: 'x'.repeat(500), isTop: true,
                    },
                ],
            },
        },
    },
};

const jobNuxt = {
    data: {
        user: null,
        getJobs: {
            id: 57282450,
            company: { id: 540791, name: '矽格股份有限公司', industries: [{ code: 100602, name: '半導體製造' }] },
            description: {
                jobPosition: 'MES工程師（北興廠）',
                responsibilities: '1. 生產系統改寫及功能提升\n2. MES系統開發及維護',
                salary: { type: { name: '面議（經常性薪資達 4 萬元或以上）' }, from: 40000, to: null, hideSalary: true },
                jobTypes: [{ name: '全職' }],
                shiftDescription: '08:30-17:30 /週休二日',
                benefits: [{ code: 1005, name: '年終獎金' }],
            },
            location: { workCityCodes: [{ code: 100700, name: '新竹縣' }, { code: 100708, name: '竹東鎮' }], workCityAddress: '北興路一段436號' },
            requirement: {
                experience: { type: 'atLeastYears', value: 3 },
                education: { qualifications: [{ name: '大學' }, { name: '碩士' }] },
                majors: [{ name: '資訊工程學類' }],
                languages: [{ name: '英文' }],
                computerSkills: [{ name: 'C#' }],
                additional: '1. 熟悉製造流程系統佳',
            },
            status: { isOpen: true, numberOfApplicantsString: '1 ~ 5 人' },
            updatedAt: '2026-12-05T00:10:00.82Z',
        },
    },
};

async function runTests() {
    console.log("🏃 Running 1111 Tests...");

    // --- Nuxt 3 的 devalue 格式 ---
    const flat = [
        { data: 1, state: 4 },
        ['Reactive', 2],
        { user: -2, list: 3 },
        [5, 5],
        ['Map', 6, 7],
        'x',
        'k',
        'v',
    ];
    const un = unflattenNuxtData(flat);
    assert(un.data.user === null, "-2 is null");
    assert(un.data.list.length === 2 && un.data.list[0] === 'x', "Arrays and shared references");
    assert(un.state.k === 'v', "Map becomes a plain object");
    let threw = false;
    try { unflattenNuxtData({}); } catch { threw = true; }
    assert(threw, "Non-array payload throws");

    // --- 縣市代碼與搜尋網址 ---
    assert(cityCodes1111('台中、彰化').codes.join(',') === '100900,101200', "台中、彰化 → codes");
    assert(cityCodes1111('臺北市').codes.join(',') === '100100', "臺 and 市 are normalized");
    assert(cityCodes1111('新竹').codes.join(',') === '100600,100700', "新竹 covers city and county");
    const built = build1111Search({ keyword: 'MES', page: 2, location: '台中、彰化' });
    const u = new URL(built.url);
    assert(u.pathname === '/search/job' && u.searchParams.get('ks') === 'MES' && u.searchParams.get('page') === '2', "Keyword and page");
    assert(u.searchParams.get('c0') === '100900,101200' && built.locationApplied, "Cities are comma-separated in c0");
    const odd = build1111Search({ keyword: 'x', location: '火星' });
    assert(!odd.locationApplied && odd.unmatchedLocations[0] === '火星' && !new URL(odd.url).searchParams.has('c0'), "Unknown place is reported");

    // --- 搜尋結果 ---
    const page = parse1111Search(searchNuxt);
    assert(page.total === 83 && page.totalPages === 3 && page.results.length === 2, "Totals and results");
    const first = page.results[0];
    assert(first.url === 'https://www.1111.com.tw/job/132478882/' && first.company === '鴻達錩精密五金有限公司', "URL and company");
    assert(first.location === '台中市大里區' && first.salary === '月薪 50,000元以上', "Location and salary");
    assert(page.results[1].summary!.length === 301, "Long description is cut");
    assert(parse1111Search(searchNuxt, { excludeAds: true }).results.length === 1, "excludeAds drops pinned jobs");
    threw = false;
    try { parse1111Search({ data: {} }); } catch { threw = true; }
    assert(threw, "Unexpected structure must throw");

    // --- 職缺頁 ---
    assert(parse1111JobUrl('https://www.1111.com.tw/job/57282450/?mid=searchlist') === '57282450', "Job URL with query");
    assert(parse1111JobUrl('https://www.1111.com.tw/corp/540791/') === null, "Company page is not a job");
    const job = parse1111Job(jobNuxt, 'https://www.1111.com.tw/job/57282450/')!;
    assert(job.title === 'MES工程師（北興廠）' && job.company === '矽格股份有限公司', "Title and company");
    assert(job.location === '新竹縣竹東鎮北興路一段436號', "Location with address");
    assert(job.salary === '面議（經常性薪資達 4 萬元或以上）', "Salary text");
    assert(job.description.startsWith('1. 生產系統改寫'), "Description");
    const req = (job.extra as any).requirements as string;
    assert(req.includes('工作經驗：3 年以上') && req.includes('學歷：大學、碩士') && req.includes('其他條件'), "Requirements text");
    assert(job.isApplied === null, "Applied status unknown when logged out");
    assert(parse1111Job({ data: { getJobs: null } }, 'u') === null, "Missing job → null");
    // 2026-12-09 實測：有薪資範圍時 type.name 只有「月薪」，金額在 from/to
    const ranged = JSON.parse(JSON.stringify(jobNuxt));
    ranged.data.getJobs.description.salary = { type: { name: '月薪' }, from: 55200, to: 95000, hideSalary: false };
    assert(parse1111Job(ranged, 'u')!.salary === '月薪 55,200元~95,000元', "Salary unit plus range");
    ranged.data.getJobs.description.salary = { type: { name: '月薪' }, from: 40000, to: null };
    assert(parse1111Job(ranged, 'u')!.salary === '月薪 40,000元以上', "Salary unit plus minimum");

    // --- 登入 ---
    assert(loggedIn1111(searchNuxt) === false, "user null → logged out");
    assert(loggedIn1111({ data: { user: { name: 'x' } } }) === true, "user object → logged in");
    assert(loggedIn1111({}) === null, "Unknown structure");

    console.log("✅ 1111 Tests Passed!");
}

runTests().catch(err => {
    console.error(err);
    process.exit(1);
});
