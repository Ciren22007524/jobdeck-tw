import { ALL_PLATFORMS, findPlatformByUrl } from '../core/registry';
import { toJob104SearchArgs } from '../platforms/job104';
import { buildSearchUrl } from '../platforms/job104/tools/search';
import { buildCakeSearchUrl } from '../platforms/cake';
import { buildYouratorSearchUrl } from '../platforms/yourator';
import { build1111SearchUrl } from '../platforms/job1111';
import { buildLinkedInSearchUrl } from '../platforms/linkedin';
import { ignoredFilters } from '../platforms/shared/filters';
import { NotImplementedError } from '../core/types';

function assert(condition: boolean, message: string) {
    if (!condition) throw new Error(`❌ Assertion Failed: ${message}`);
}

async function runTests() {
    console.log("🏃 Running Platform Routing & Search URL Tests...");

    // --- 平台路由：依 hostname 判斷 ---
    const route = (url: string) => findPlatformByUrl(url)?.id ?? null;
    assert(route("https://www.104.com.tw/job/7bsyk") === '104', "104 job page");
    assert(route("https://m.104.com.tw/job/7bsyk") === '104', "104 mobile subdomain");
    assert(route("https://www.cake.me/companies/acme/jobs/backend") === 'cake', "Cake job page");
    assert(route("https://www.yourator.co/companies/Acme/jobs/123") === 'yourator', "Yourator job page");
    assert(route("https://www.1111.com.tw/job/123456/") === '1111', "1111 job page");
    assert(route("https://www.linkedin.com/jobs/view/123") === 'linkedin', "LinkedIn job page");
    assert(route("https://tw.linkedin.com/jobs/view/123") === 'linkedin', "LinkedIn country subdomain");
    assert(route("https://evil.com/?u=https://www.104.com.tw/job/1") === null, "Query strings must not decide the platform");
    assert(route("https://www.104.com.tw.evil.com/job/1") === null, "Look-alike hosts must not match");
    assert(route("https://not104.com.tw/job/1") === null, "Suffix without dot boundary must not match");
    assert(route("not a url") === null, "Invalid URL routes nowhere");

    const ids = ALL_PLATFORMS.map(p => p.id).join(',');
    assert(ids === '104,cake,yourator,1111,linkedin', "All five platforms are registered");

    // --- 104：統一條件對應到 104 參數 ---
    const args = toJob104SearchArgs({ keyword: "Node.js", excludeAds: true, sort: 'newest', salaryMin: 50000 });
    assert(args.excludeFeatured === true, "excludeAds maps to 104 excludeFeatured");
    const url104 = new URL(buildSearchUrl(args));
    assert(url104.searchParams.get('keyword') === 'Node.js', "104 keyword");
    assert(url104.searchParams.get('order') === '16' && url104.searchParams.get('scmin') === '50000', "104 sort and salary");

    // --- 尚未驗證的平台搜尋網址 ---
    const cakeUrl = new URL(buildCakeSearchUrl({ keyword: "前端 工程師", page: 2 }));
    assert(cakeUrl.hostname === 'www.cake.me' && decodeURIComponent(cakeUrl.pathname) === '/jobs/前端 工程師', "Cake keyword goes in the path");
    assert(cakeUrl.searchParams.get('page') === '2', "Cake page param");
    assert(!new URL(buildCakeSearchUrl({ keyword: "x", page: 1 })).searchParams.has('page'), "Page 1 is omitted");
    const cakeLoc = new URL(buildCakeSearchUrl({ keyword: "MES", location: "臺中、新竹" }));
    assert(cakeLoc.searchParams.get('location_list[0]') === '台中市, 台灣', "Cake location uses 台 and ', 台灣'");
    assert(cakeLoc.searchParams.get('location_list[1]') === '新竹市, 台灣' && cakeLoc.searchParams.get('location_list[2]') === '新竹縣, 台灣', "新竹 → city and county");
    assert(!new URL(buildCakeSearchUrl({ keyword: "x", location: "西屯區" })).search.includes('location_list'), "Unknown place adds no location param");

    const yUrl = new URL(buildYouratorSearchUrl({ keyword: "React" }));
    assert(yUrl.searchParams.getAll('term[]')[0] === 'React', "Yourator keyword in term[]");

    const u1111 = new URL(build1111SearchUrl({ keyword: "會計", page: 3 }));
    assert(u1111.searchParams.get('ks') === '會計' && u1111.searchParams.get('page') === '3', "1111 keyword and page");

    const li = new URL(buildLinkedInSearchUrl({ keyword: "Go", page: 3 }));
    assert(li.searchParams.get('keywords') === 'Go', "LinkedIn keywords");
    assert(li.searchParams.get('location') === 'Taiwan', "LinkedIn defaults to Taiwan");
    assert(li.searchParams.get('start') === '50', "LinkedIn page 3 starts at 50");

    // --- 不支援的條件要回報 ---
    const ignored = ignoredFilters({ keyword: "x", location: "台北", salaryMin: 1, sort: 'relevance' }, ['location']);
    assert(ignored.join(',') === 'salaryMin', "Only set-but-unsupported filters are reported; default sort is not");

    // --- 骨架平台不假裝能用 ---
    let notImpl = false;
    try { await findPlatformByUrl("https://www.linkedin.com/")!.search({ keyword: "x" }); }
    catch (e) { notImpl = e instanceof NotImplementedError; }
    assert(notImpl, "Skeleton platforms throw NotImplementedError instead of guessing");

    console.log("✅ Platform Routing & Search URL Tests Passed!");
}

runTests().catch(err => {
    console.error(err);
    process.exit(1);
});
