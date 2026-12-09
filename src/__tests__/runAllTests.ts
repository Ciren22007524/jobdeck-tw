// 改寫自 YuJunWang/104-job-hunter-mcp@97af91c 的 src/__tests__/runAllTests.ts（ISC，見 NOTICE）
import { execSync } from 'child_process';
import * as path from 'path';

const testFiles = [
    'src/__tests__/url.test.ts',
    'src/__tests__/applyAnalysis.test.ts',
    'src/__tests__/applyAnalysisTool.test.ts',
    'src/__tests__/search.test.ts',
    'src/__tests__/company.test.ts',
    'src/__tests__/singletonLock.test.ts',
    'src/__tests__/config.test.ts',
    'src/__tests__/applied.test.ts',
    'src/__tests__/platforms.test.ts',
    'src/__tests__/cake.test.ts',
    'src/__tests__/shared.test.ts',
    'src/__tests__/inspect.test.ts',
    'src/__tests__/yourator.test.ts',
    'src/__tests__/job1111.test.ts',
    'src/__tests__/dashboard.test.ts',
    'src/__tests__/activity.test.ts'
];

console.log(`🚀 Executing ${testFiles.length} Test Suites...`);

for (const file of testFiles) {
    const fullPath = path.resolve(__dirname, '..', '..', file);
    console.log(`\n==============================\n▶ Running ${file}\n==============================`);
    execSync(`npx tsx "${fullPath}"`, { stdio: 'inherit' });
}

console.log(`\n🎉 All ${testFiles.length} Test Suites Passed Successfully!\n`);
