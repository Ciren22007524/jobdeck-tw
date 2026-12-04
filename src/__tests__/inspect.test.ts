import { looksBlocked, summarizeJson, urlToFileName } from '../cli/inspectSummary';

function assert(condition: boolean, message: string) {
    if (!condition) throw new Error(`❌ Assertion Failed: ${message}`);
}

async function runTests() {
    console.log("🏃 Running Inspect Tool Tests...");

    const lines = summarizeJson({ data: { list: [{ jobName: '工程師', salary: 50000 }, { jobName: 'x' }], total: 2 }, email: 'me@example.com' });
    assert(lines[0] === '$: object{2}', "Root is described");
    assert(lines.includes('data.list: array[2]') && lines.includes('data.list[0].jobName: string(3)'), "Arrays expand only their first item");
    assert(lines.includes('data.list[0].salary: number') && lines.includes('data.total: number'), "Numbers are typed");
    assert(!lines.some(l => l.includes('me@example.com') || l.includes('工程師')), "String contents are never printed");
    assert(!lines.some(l => l.startsWith('data.list[1]')), "Later array items are skipped");

    const capped = summarizeJson({ a: Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`k${i}`, i])) }, { maxLines: 5 });
    assert(capped.length === 6 && capped[5].includes('只顯示前 5 行'), "Output is capped with a note");
    assert(summarizeJson({ a: { b: { c: { d: 1 } } } }, { maxDepth: 2 }).join('|') === '$: object{1}|a: object{1}|a.b: object{1}', "Depth is limited");

    assert(looksBlocked(403, '') && looksBlocked(449, '') && looksBlocked(null, 'Just a moment...'), "Challenge pages are detected");
    assert(!looksBlocked(200, 'Java 工程師職缺'), "Normal pages are not flagged");

    assert(urlToFileName('https://www.cake.me/api/jobs?q=1', 3) === '03-www.cake.me_api_jobs.json', "File names drop the query and unsafe characters");

    console.log("✅ Inspect Tool Tests Passed!");
}

runTests().catch(err => {
    console.error(err);
    process.exit(1);
});
