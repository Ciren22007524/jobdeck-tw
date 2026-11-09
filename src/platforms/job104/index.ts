import {
    JobDetail, JobSummary, Platform, PrepareArgs, PrepareResult, PrepareStatus, SearchQuery, hostMatches,
} from '../../core/types';
import { searchJobs, SearchArgs } from './tools/search';
import { getJobDetails } from './tools/details';
import { checkSession } from './tools/session';
import { prepareApplication } from './tools/apply';
import { getCoverLetters } from './tools/letters';

/** 統一搜尋條件 → 104 搜尋參數（104 支援全部條件，不會有 ignoredFilters） */
export function toJob104SearchArgs(q: SearchQuery): SearchArgs {
    return {
        keyword: q.keyword,
        location: q.location,
        page: q.page ?? 1,
        salaryMin: q.salaryMin,
        excludeNegotiable: q.excludeNegotiable ?? false,
        excludeFeatured: q.excludeAds ?? false,
        remote: q.remote,
        jobType: q.jobType,
        sort: q.sort ?? 'relevance',
    };
}

function throwIfError<T extends object>(result: T): Exclude<T, { error: string }> {
    if ('error' in result && typeof (result as any).error === 'string') {
        throw new Error((result as any).error);
    }
    return result as Exclude<T, { error: string }>;
}

export const job104: Platform = {
    id: '104',
    name: '104 人力銀行',
    status: 'stable',
    loginUrl: 'https://pda.104.com.tw/login/index',
    ownsUrl: (url: string) => hostMatches(url, '104.com.tw'),

    async checkSession() {
        const r = await checkSession({});
        return { platform: '104', loggedIn: r.logged_in, message: r.message, currentUrl: r.current_url };
    },

    async search(q: SearchQuery) {
        const r = throwIfError(await searchJobs(toJob104SearchArgs(q)));
        const results: JobSummary[] = r.results.map((j: any) => ({
            platform: '104',
            id: j.jobId,
            title: j.title,
            company: j.company,
            salary: j.salary,
            location: j.location,
            url: j.link,
            summary: j.description,
            skills: j.skills,
            extra: { applyRange: j.applyRange, isFeatured: j.isFeatured },
        }));
        return {
            platform: '104',
            keyword: q.keyword,
            page: q.page ?? 1,
            total: 'total' in r && typeof r.total === 'number' ? r.total : null,
            results,
            ignoredFilters: [],
            ...('warning' in r && r.warning ? { warning: r.warning } : {}),
            ...('hint' in r && r.hint ? { hint: r.hint } : {}),
        };
    },

    async getDetails(url: string): Promise<JobDetail> {
        const d = throwIfError(await getJobDetails({ job_url: url }));
        const { title, company, salary, workPlace, description, isApplied, ...rest } = d;
        return {
            platform: '104',
            url,
            title,
            company,
            salary,
            location: workPlace,
            description,
            isApplied,
            extra: rest,
        };
    },

    async prepareApplication(args: PrepareArgs): Promise<PrepareResult> {
        const r: any = await prepareApplication({
            job_url: args.jobUrl,
            template_title: args.templateTitle,
            cover_letter_text: args.coverLetterText,
            screenshot: args.screenshot ?? false,
        });
        return {
            platform: '104',
            status: r.status as PrepareStatus,
            message: r.message ?? r.error ?? '',
            ...(r.failed_step ? { failedStep: r.failed_step } : {}),
            ...(r.status === 'ready' ? { screenshotPath: r.screenshot_path ?? null } : {}),
            ...(r.warnings ? { warnings: r.warnings } : {}),
            ...(r.status === 'ready' ? {
                details: {
                    selectedTemplate: r.selected_template,
                    coverLetterFilled: r.cover_letter_filled,
                },
            } : {}),
        };
    },

    async getCoverLetters(jobUrl: string) {
        const r = throwIfError(await getCoverLetters({ job_url: jobUrl }));
        return { platform: '104', templates: r.templates };
    },
};
