import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { MAX_ENTRIES, addPending, listPending, logActivity, readActivity, resolvePending, setActivityDir } from '../core/activity';

function assert(condition: boolean, message: string) {
    if (!condition) throw new Error(`❌ Assertion Failed: ${message}`);
}

async function runTests() {
    console.log("🏃 Running Activity Log Tests...");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jobdeck-activity-'));
    setActivityDir(dir);

    assert(readActivity().length === 0 && listPending().length === 0, "Empty before anything is written");

    logActivity({ tool: 'jobs_search', platforms: ['104'], ok: true, summary: 'a' }, new Date('2026-12-09T10:00:00Z'));
    logActivity({ tool: 'jobs_get_details', platforms: ['1111'], ok: false, summary: 'b' }, new Date('2026-12-09T10:01:00Z'));
    const recent = readActivity();
    assert(recent.length === 2 && recent[0].summary === 'b' && recent[0].at === '2026-12-09T10:01:00.000Z', "Newest first");
    assert(readActivity(1).length === 1, "Limit");

    for (let i = 0; i < MAX_ENTRIES + 120; i++) logActivity({ tool: 't', ok: true, summary: String(i) });
    const lines = fs.readFileSync(path.join(dir, 'activity.jsonl'), 'utf-8').split('\n').filter(Boolean);
    assert(lines.length <= MAX_ENTRIES + 100, "Log is trimmed");
    assert(readActivity(1)[0].summary === String(MAX_ENTRIES + 119), "Trimming keeps the newest");

    // 每個平台只有一個代填分頁：同平台的新代填會取代舊的
    let r = addPending({ platform: '104', jobUrl: 'https://www.104.com.tw/job/a', title: 'A' });
    assert(r.replaced.length === 0, "First pending replaces nothing");
    addPending({ platform: '1111', jobUrl: 'https://www.1111.com.tw/job/1/' });
    r = addPending({ platform: '104', jobUrl: 'https://www.104.com.tw/job/b', title: 'B' });
    assert(r.replaced.length === 1 && r.replaced[0].title === 'A', "Same platform replaces the previous one");
    assert(listPending().map(p => p.jobUrl).sort().join(',') === 'https://www.104.com.tw/job/b,https://www.1111.com.tw/job/1/', "One pending per platform");
    r = addPending({ platform: '104', jobUrl: 'https://www.104.com.tw/job/b' });
    assert(r.replaced.length === 0, "Re-preparing the same job is not a replacement");

    assert(resolvePending('https://www.1111.com.tw/job/1/') === true && listPending().length === 1, "Resolve removes it");
    assert(resolvePending('https://nope') === false, "Unknown URL");

    fs.rmSync(dir, { recursive: true, force: true });
    console.log("✅ Activity Log Tests Passed!");
}

runTests().catch(err => {
    console.error(err);
    process.exit(1);
});
