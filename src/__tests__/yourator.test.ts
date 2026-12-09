import {
    buildYouratorApiUrl, buildYouratorSearchUrl, parseYouratorJobPage, parseYouratorJobUrl, parseYouratorSearch,
    youratorAreaCodes, youratorLoggedIn,
} from '../platforms/yourator/parse';

function assert(condition: boolean, message: string) {
    if (!condition) throw new Error(`❌ Assertion Failed: ${message}`);
}

// 2026-12-09 真實 API 回應（/api/v4/jobs?term[]=MES&area[]=KHH，只留前兩筆、刪掉圖片欄位）
const searchFixture = {
    payload: {
        hasMore: true, currentPage: 1, nextPage: 2, nextCursor: null, recommendedJobs: [], trendingKeywords: [],
        jobs: [
            {
                id: 49039, name: '【高雄】MES開發工程師', path: '/companies/unitedorthopedic/jobs/49039',
                salary: '面議（經常性薪資達4萬元）', lastActiveAt: '一個月內更新', location: '高雄市', companyId: 3634, tags: [],
                company: { id: 3634, path: '/companies/unitedorthopedic', brand: 'United Orthopedic Corporation', badges: ['verified'] },
                thirdPartyUrl: 'https://unitedorthopedic.teamdoor.io/s/ffNXgMsE', follow: false, externalSource: 'teamdoor',
            },
            {
                id: 46379, name: '高雄市＿儲備幹部MA', path: '/companies/ph2/jobs/46379',
                salary: 'NT$ 35,000 - 40,000 (月薪)', lastActiveAt: '一週內更新', location: '高雄市', companyId: 1625, tags: [],
                company: { id: 1625, path: '/companies/ph2', brand: '百瀚智能教育', badges: ['aama', 'verified'] },
                thirdPartyUrl: null, follow: false, externalSource: null,
            },
        ],
    },
};

// 2026-12-09 真實職缺頁（未登入）用 extractYouratorJobPage 取出的資料，福利段落有刪減
const jobPageFixture = {
    ld: [JSON.stringify({
        '@context': 'https://schema.org/', '@type': 'JobPosting', title: '【高雄】MES開發工程師',
        description: '<p>1. MES系統建置與開發<br><br />2. ERP與MES自動報工整合<br></p>',
        identifier: { '@type': 'PropertyValue', name: '聯合骨科器材股份有限公司', value: 49039 },
        datePosted: '2026-11-24 12:35:23 +0800', validThrough: '2112-09-03', employmentType: 'FULL_TIME',
        hiringOrganization: { '@type': 'Organization', name: 'United Orthopedic Corporation', sameAs: '' },
        jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', streetAddress: '', addressLocality: '高雄市', addressRegion: '高雄市', addressCountry: 'TW' } },
    })],
    sections: [
        { heading: '工作內容', text: '1. MES系統建置與開發\n2. ERP與MES自動報工整合' },
        { heading: '條件要求', text: '工作經歷: 2年以上\n學歷要求: 大學、碩士\n擅長工具: C#、Visual Basic .net、Java' },
        { heading: '員工福利', text: '法定項目\n週休二日、勞保、健保' },
        { heading: '薪資範圍', text: '面議（經常性薪資達4萬元）' },
    ],
    applyButtons: ['立即應徵', '立即應徵', '立即應徵'],
    loginLinks: 2,
    jobType: ['正職'],
};

async function runTests() {
    console.log("🏃 Running Yourator Tests...");

    // --- 地區代碼 ---
    assert(youratorAreaCodes('台中').codes.join(',') === 'TXG', "台中 → TXG");
    assert(youratorAreaCodes('臺北市、新北').codes.join(',') === 'TPE,NWT', "Several areas");
    assert(youratorAreaCodes('新竹').codes.join(',') === 'HSZ,HSQ', "新竹 covers city and county");
    const odd = youratorAreaCodes('台中、火星');
    assert(odd.codes.join(',') === 'TXG' && odd.unmatched.join(',') === '火星', "Unknown places are reported");

    // --- 搜尋網址 ---
    const api = buildYouratorApiUrl({ keyword: 'MES', page: 2, location: '台中', sort: 'newest', remote: 'full' });
    const u = new URL(api.url);
    assert(u.pathname === '/api/v4/jobs' && u.searchParams.getAll('term[]')[0] === 'MES', "Keyword in term[]");
    assert(u.searchParams.get('page') === '2' && u.searchParams.getAll('area[]').join(',') === 'TXG', "Page and area");
    assert(u.searchParams.get('sort') === 'newest' && u.searchParams.getAll('remote_work[]').join(',') === 'full', "Sort and remote");
    assert(api.locationApplied && api.unmatchedLocations.length === 0, "Location is applied");
    const none = buildYouratorApiUrl({ keyword: 'x', location: '火星', sort: 'relevance', remote: 'any' });
    assert(!none.locationApplied && !new URL(none.url).searchParams.has('sort') && !new URL(none.url).searchParams.has('remote_work[]'), "Defaults add no params");
    assert(buildYouratorSearchUrl({ keyword: 'React' }).startsWith('https://www.yourator.co/jobs?term%5B%5D=React'), "Search page URL");

    // --- 搜尋結果 ---
    const page = parseYouratorSearch(searchFixture);
    assert(page.results.length === 2 && page.hasMore === true, "Two results, more pages");
    const first = page.results[0];
    assert(first.url === 'https://www.yourator.co/companies/unitedorthopedic/jobs/49039' && first.id === '49039', "URL and id");
    assert(first.company === 'United Orthopedic Corporation' && first.location === '高雄市', "Company and location");
    assert(page.results[1].salary === 'NT$ 35,000 - 40,000 (月薪)', "Salary text is kept as shown");
    assert((first.extra as any).externalSource === 'teamdoor', "Third-party application is flagged");
    let threw = false;
    try { parseYouratorSearch({ payload: {} }); } catch { threw = true; }
    assert(threw, "Unexpected structure must throw");

    // --- 職缺頁 ---
    assert(parseYouratorJobUrl('https://www.yourator.co/companies/compal/jobs/47124')?.jobId === '47124', "Job URL");
    assert(parseYouratorJobUrl('https://www.yourator.co/companies/compal') === null, "Company page is not a job");
    const job = parseYouratorJobPage(jobPageFixture, 'https://www.yourator.co/companies/unitedorthopedic/jobs/49039')!;
    assert(job.title === '【高雄】MES開發工程師' && job.company === 'United Orthopedic Corporation', "Title and company");
    assert(job.location === '高雄市', "Location from JobPosting");
    assert(job.salary === '面議（經常性薪資達4萬元）', "Salary from the page, not the JobPosting");
    assert(job.description === '1. MES系統建置與開發\n2. ERP與MES自動報工整合', "Description from the page section");
    assert((job.extra as any).requirements.includes('工作經歷: 2年以上'), "Requirements");
    assert(job.isApplied === null, "Not logged in → applied status unknown");
    const applied = parseYouratorJobPage({ ...jobPageFixture, loginLinks: 0, applyButtons: ['已應徵'] }, 'u')!;
    assert(applied.isApplied === true, "已應徵 button → applied");
    assert(parseYouratorJobPage({ ...jobPageFixture, ld: ['not json'] }, 'u') === null, "No JobPosting → null");

    // --- 登入 ---
    assert(youratorLoggedIn(2) === false && youratorLoggedIn(0) === null, "Login links mean logged out");

    console.log("✅ Yourator Tests Passed!");
}

runTests().catch(err => {
    console.error(err);
    process.exit(1);
});
