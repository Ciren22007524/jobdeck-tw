/**
 * Nuxt 3 把伺服器端資料放在 <script id="__NUXT_DATA__">，格式是 devalue 的「攤平陣列」：
 * 陣列第 0 個元素是根物件，物件／陣列裡的值都是指向其他元素的索引，
 * 特殊型別寫成 ['Reactive', i]、['Date', '…'] 等。這裡把它還原成一般的物件。
 * 參考 https://github.com/Rich-Harris/devalue（unflatten）。
 */

const WRAPPERS = new Set(['Reactive', 'ShallowReactive', 'Ref', 'ShallowRef', 'EmptyRef', 'EmptyShallowRef', 'NuxtError', 'Island']);

export function unflattenNuxtData(flat: unknown): any {
    if (!Array.isArray(flat) || flat.length === 0) {
        throw new Error('__NUXT_DATA__ 不是預期的 devalue 陣列，網站可能改版。');
    }
    const arr = flat as unknown[];
    const done = new Map<number, unknown>();

    const hydrate = (i: number): unknown => {
        if (i === -1) return undefined;
        if (i === -2) return null;
        if (i === -3) return NaN;
        if (i === -4) return Infinity;
        if (i === -5) return -Infinity;
        if (i === -6) return -0;
        if (done.has(i)) return done.get(i);
        const v = arr[i];
        if (v === null || typeof v !== 'object') {
            done.set(i, v);
            return v;
        }
        if (Array.isArray(v)) {
            if (typeof v[0] === 'string') {
                const tag = v[0];
                if (WRAPPERS.has(tag)) {
                    const inner = hydrate(v[1] as number);
                    done.set(i, inner);
                    return inner;
                }
                if (tag === 'Date') {
                    const d = new Date(v[1] as string);
                    done.set(i, d);
                    return d;
                }
                if (tag === 'Set') {
                    const s: unknown[] = [];
                    done.set(i, s);
                    for (let k = 1; k < v.length; k++) s.push(hydrate(v[k] as number));
                    return s;
                }
                if (tag === 'Map' || tag === 'null') {
                    const o: Record<string, unknown> = {};
                    done.set(i, o);
                    for (let k = 1; k < v.length; k += 2) o[String(tag === 'Map' ? hydrate(v[k] as number) : v[k])] = hydrate(v[k + 1] as number);
                    return o;
                }
            }
            const out: unknown[] = new Array(v.length);
            done.set(i, out);
            for (let k = 0; k < v.length; k++) out[k] = hydrate(v[k] as number);
            return out;
        }
        const obj: Record<string, unknown> = {};
        done.set(i, obj);
        for (const [k, idx] of Object.entries(v as Record<string, number>)) obj[k] = hydrate(idx);
        return obj;
    };

    return hydrate(0);
}
