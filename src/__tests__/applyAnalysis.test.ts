// 改寫自 YuJunWang/104-job-hunter-mcp@97af91c 的 src/__tests__/applyAnalysis.test.ts（ISC，見 NOTICE）
import { slugToJobNo, inferApplicantCount, parseApplyRange, normalizeApplyAnalysis } from '../platforms/job104/utils/applyAnalysis';

function assert(condition: boolean, message: string) {
    if (!condition) throw new Error(`❌ Assertion Failed: ${message}`);
}

async function runTests() {
    console.log("🏃 Running Applicant Analysis Tests...");

    // 1. Slug to jobNo conversion (base36 to base10)
    assert(slugToJobNo("7bsyk") === 12308060, "7bsyk should map to decimal 12308060");
    assert(slugToJobNo("7BSYK") === 12308060, "slug conversion should be case-insensitive");
    let caughtSlug = false;
    try { slugToJobNo("invalid-slug!"); } catch { caughtSlug = true; }
    assert(caughtSlug, "Invalid slug characters should throw");

    // 2. parseApplyRange
    assert(parseApplyRange(1).label === "0~5 人" && parseApplyRange(1).min === 0 && parseApplyRange(1).max === 5, "range 1");
    assert(parseApplyRange(2).label === "6~10 人" && parseApplyRange(2).min === 6 && parseApplyRange(2).max === 10, "range 2");
    assert(parseApplyRange(3).label === "11~30 人" && parseApplyRange(3).min === 11 && parseApplyRange(3).max === 30, "range 3");
    assert(parseApplyRange(4).label === "30 人以上" && parseApplyRange(4).min === 31, "range 4");

    // 3. Mathematical applicant count inference
    // In job 80ao3, percents are [50.00, 50.00] (education: 4 master, 4 bachelor, total 8 in 6~10人)
    const candidates8 = inferApplicantCount([50.00, 12.50, 37.50], { min: 6, max: 10 });
    assert(candidates8.length === 1 && candidates8[0] === 8, "[50.00, 12.50, 37.50] in 6~10 has the single solution 8");

    // 若 n 符合，2n、3n 也必定符合：真實 40 人、50/50、25/75、20/80 在「30 人以上」區間多解
    const ambiguous = inferApplicantCount([50, 50, 25, 75, 20, 80], { min: 31, max: 5000 });
    assert(ambiguous[0] === 40 && ambiguous.length > 1, "Multiples of a solution must also be returned as candidates");
    const ambiguousNorm = normalizeApplyAnalysis({
        edu: { "0": { eduName: "大學", percent: "50.00" }, "1": { eduName: "碩士", percent: "50.00" } },
        yearRange: { "0": { yearRangeName: "26~30歲", percent: "25.00" }, "1": { yearRangeName: "31~35歲", percent: "75.00" } },
        exp: { "0": { expName: "1~3年", percent: "20.00" }, "1": { expName: "3~5年", percent: "80.00" } },
    }, { jobId: "x", jobNo: 1, rangeCode: 4 });
    assert(ambiguousNorm.total === null, "Ambiguous total must not be reported as an exact number");
    assert(ambiguousNorm.totalBasis === 'ambiguous', "totalBasis should be ambiguous");
    assert(ambiguousNorm.totalMin === 40, "totalMin should be the smallest candidate");
    assert(ambiguousNorm.countBasis === 'lower_bound', "Counts derived from totalMin must be marked as lower bounds");
    assert(ambiguousNorm.edu[0].count === 20, "Counts should be computed from totalMin");

    // 區間內只有一個解時才標 exact
    const exactNorm = normalizeApplyAnalysis({
        edu: { "0": { eduName: "碩博士", percent: "50.00" }, "1": { eduName: "大學", percent: "12.50" }, "2": { eduName: "專科", percent: "37.50" } },
    }, { jobId: "y", jobNo: 2, rangeCode: 2 });
    assert(exactNorm.total === 8 && exactNorm.totalBasis === 'exact' && exactNorm.countBasis === 'exact', "Single candidate is exact");

    // 4. normalizeApplyAnalysis
    const mockRaw = {
        edu: {
            "0": { eduName: "碩博士", count: 0, percent: "50.00" },
            "1": { eduName: "大學", count: 0, percent: "50.00" },
            update_time: "2026-10-28 10:00:00",
            total: 0
        },
        yearRange: {
            "0": { yearRangeName: "26~30歲", count: 0, percent: "100.00" }
        },
        exp: {
            "0": { expName: "1~3年", count: 0, percent: "100.00" }
        },
        language: {},
        major: {},
        skill: {
            "0": { skillName: "TypeScript", count: 0, percent: "100.00" }
        },
        certificate: {}
    };

    const normalized = normalizeApplyAnalysis(mockRaw, {
        jobId: "80ao3",
        jobNo: 123456,
        rangeCode: 2 // 6~10人
    });

    // 50/50/100/100 在 6~10 人有 6、8、10 三個解
    assert(normalized.total === null && normalized.totalMin === 6, "6, 8, 10 all fit; total must be null and totalMin 6");
    assert(normalized.totalBasis === 'ambiguous', "totalBasis should be ambiguous");
    assert(normalized.totalCandidates.join(',') === '6,8,10', "All candidates in range should be listed");
    assert(normalized.edu.length === 2, "Edu length should be 2");
    assert(normalized.edu[0].name === "碩博士", "First edu item should match");
    assert(normalized.edu[0].count === 3, "Edu count should be calculated from totalMin");
    assert(normalized.skills[0].name === "TypeScript", "Skill should be normalized");

    console.log("✅ All Applicant Analysis Tests Passed!");
}

runTests().catch(err => {
    console.error(err);
    process.exit(1);
});
