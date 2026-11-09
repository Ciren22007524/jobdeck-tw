import { decideLock, parseLockTarget } from '../core/singletonLock';

function assert(condition: boolean, message: string) {
    if (!condition) throw new Error(`❌ Assertion Failed: ${message}`);
}

async function runTests() {
    console.log("🏃 Running SingletonLock Tests...");

    const owner = parseLockTarget("my-laptop.local-4242");
    assert(owner?.host === "my-laptop.local" && owner?.pid === 4242, "Host may contain dashes; PID is the last segment");
    assert(parseLockTarget("garbage") === null, "Unparseable target returns null");

    const alive = () => true;
    const dead = () => false;

    assert(decideLock(null, "b", dead).action === 'none', "No lock, nothing to do");
    assert(decideLock("b-123", "b", alive).action === 'in_use', "Live local owner must not be removed");
    assert(decideLock("b-123", "b", dead).action === 'remove', "Dead local owner is a stale lock");
    assert(decideLock("other-123", "b", dead).action === 'in_use', "Owner on another host cannot be checked; treat as in use");
    assert(decideLock("garbage", "b", dead).action === 'in_use', "Unknown format is not removed");

    console.log("✅ SingletonLock Tests Passed!");
}

runTests().catch(err => {
    console.error(err);
    process.exit(1);
});
