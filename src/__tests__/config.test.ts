import * as path from 'path';
import { resolveConfig } from '../core/config';
import { computeWait } from '../core/pacing';

function assert(condition: boolean, message: string) {
    if (!condition) throw new Error(`❌ Assertion Failed: ${message}`);
}

async function runTests() {
    console.log("🏃 Running Config & Pacing Tests...");
    const root = path.resolve('/repo');

    // --- 預設值 ---
    const def = resolveConfig({}, {}, root);
    assert(def.platforms['104'].enabled, "104 is enabled by default");
    assert(def.profileDir === path.join(root, '.chrome-profile'), "Default profile dir is relative to repo root");

    // --- 設定檔 ---
    const fromFile = resolveConfig({ platforms: { cake: { enabled: false, minIntervalMs: 5000 } } }, {}, root);
    assert(!fromFile.platforms.cake.enabled && fromFile.platforms.cake.minIntervalMs === 5000, "Config file toggles platforms and intervals");
    assert(fromFile.warnings.length === 0, "Valid config produces no warnings");

    const removed = resolveConfig({ platforms: { linkedin: { enabled: true } } }, {}, root);
    assert(removed.warnings.some(w => w.includes('linkedin')), "Old linkedin entry in config is reported, not applied");

    const unknown = resolveConfig({ platforms: { monster: { enabled: true } } }, {}, root);
    assert(unknown.warnings.some(w => w.includes('monster')), "Unknown platform in config is reported");

    let threw = false;
    try { resolveConfig({ platforms: { cake: { enabled: 'yes' } } }, {}, root); } catch { threw = true; }
    assert(threw, "Wrong types in config file must throw");

    // --- 環境變數 ---
    const fromEnv = resolveConfig({ platforms: { yourator: { enabled: true } } }, { JOBDECK_PLATFORMS: '104, cake' }, root);
    assert(fromEnv.platforms['104'].enabled && fromEnv.platforms.cake.enabled, "Listed platforms are enabled");
    assert(!fromEnv.platforms.yourator.enabled && !fromEnv.platforms['1111'].enabled, "Env list overrides the config file");
    assert(resolveConfig({}, { CHROME_USER_DATA_DIR: '/abs/profile' }, root).profileDir === '/abs/profile', "Legacy CHROME_USER_DATA_DIR still works");

    // --- 導航間隔 ---
    assert(computeWait(undefined, 1000, 1500, 0.5) === 0, "First navigation does not wait");
    assert(computeWait(1000, 1000, 1500, 0) === 1500, "Waits the full interval right after a navigation");
    assert(computeWait(1000, 1000, 1000, 1) === 1300, "Jitter adds up to 30%");
    assert(computeWait(1000, 10000, 1500, 1) === 0, "No wait once the interval has passed");

    console.log("✅ Config & Pacing Tests Passed!");
}

runTests().catch(err => {
    console.error(err);
    process.exit(1);
});
