import { PLATFORM_IDS } from '../core/types';
import { PLATFORM_FEATURES, platformSummaries } from '../dashboard/server';
import { dashboardHtml } from '../dashboard/page';

function assert(condition: boolean, message: string) {
    if (!condition) throw new Error(`❌ Assertion Failed: ${message}`);
}

async function runTests() {
    console.log("🏃 Running Dashboard Tests...");
    for (const id of PLATFORM_IDS) assert(id in PLATFORM_FEATURES, `Features listed for ${id}`);
    const s = platformSummaries('t');
    assert(s.platforms.length === PLATFORM_IDS.length, "Every platform is shown");
    for (const p of s.platforms) {
        assert(p.loginUrl.startsWith('https://') && p.siteUrl.startsWith('https://'), `${p.id} has login and site links`);
    }
    assert(s.platforms.find(p => p.id === 'linkedin')!.enabled === false, "LinkedIn is off by default");
    const html = dashboardHtml();
    assert(html.includes('/api/status') && html.includes('/api/platforms'), "Page calls the local API");
    assert(!/https?:\/\/(?!127\.0\.0\.1)[^'"\s]+\.(js|css)/.test(html), "Page loads no external scripts or styles");
    console.log("✅ Dashboard Tests Passed!");
}

runTests().catch(err => {
    console.error(err);
    process.exit(1);
});
