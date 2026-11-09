/**
 * 判斷 104 職缺是否已應徵。
 *
 * 以 104 後端 API 的 isApplied 為準；API 沒有給出答案時，才看「應徵按鈕本身」的文字。
 * 不看整頁或祖先元素的文字：職缺內文、推薦職缺列表都可能出現「已應徵」字樣。
 */
export type AppliedState = 'applied' | 'not_applied' | 'unknown';

const APPLIED_WORDS = ['已應徵', '已投遞'];

export function appliedStateFromButtonText(text: string | null | undefined): AppliedState {
    const t = (text || '').replace(/\s+/g, '');
    if (!t) return 'unknown';
    if (APPLIED_WORDS.some(w => t.includes(w))) return 'applied';
    if (t.includes('應徵')) return 'not_applied';
    return 'unknown';
}

export function decideAppliedState(apiIsApplied: boolean | null, buttonText: string | null | undefined): AppliedState {
    if (apiIsApplied === true) return 'applied';
    if (apiIsApplied === false) return 'not_applied';
    return appliedStateFromButtonText(buttonText);
}

/** 104 職缺詳情 API 的網址（頁面載入時會呼叫其中之一） */
export function isJobDetailApiUrl(url: string, jobId: string): boolean {
    const id = jobId.replace(/[^a-z0-9]/gi, '');
    return new RegExp(`/(api/jobs|job/ajax/content)/${id}(?:[?#]|$)`, 'i').test(url);
}
