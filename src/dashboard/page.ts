/** 管理頁的 HTML（單一檔案，不依賴外部資源） */
export function dashboardHtml(): string {
    return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<title>jobdeck 管理頁</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  :root { --bg:#f5f6f8; --card:#fff; --text:#1f2329; --muted:#6b7280; --line:#e6e8eb;
          --ok:#15803d; --ok-bg:#e8f7ee; --no:#c2410c; --no-bg:#fdeee6; --unk:#92400e; --unk-bg:#fef6e0; --off:#6b7280; --off-bg:#f1f2f4; --accent:#2563eb; }
  * { box-sizing:border-box; }
  body { margin:0; font:14px/1.5 system-ui,-apple-system,"Segoe UI","Noto Sans TC","Microsoft JhengHei",sans-serif; background:var(--bg); color:var(--text); }
  .wrap { max-width:1080px; margin:0 auto; padding:28px 24px 32px; }
  header { display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap; margin-bottom:20px; }
  h1 { font-size:20px; margin:0; }
  .sub { color:var(--muted); font-size:12px; }
  .head-right { display:flex; align-items:center; gap:12px; }
  .grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(320px, 1fr)); gap:16px; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:18px; display:flex; flex-direction:column; gap:14px; }
  .card.disabled { opacity:.6; }
  .top { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; }
  .name { font-size:16px; font-weight:600; }
  .meta { color:var(--muted); font-size:12px; margin-top:2px; }
  .badge { padding:3px 10px; border-radius:999px; font-size:12px; font-weight:600; white-space:nowrap; }
  .ok { color:var(--ok); background:var(--ok-bg); } .no { color:var(--no); background:var(--no-bg); }
  .unk { color:var(--unk); background:var(--unk-bg); } .off { color:var(--off); background:var(--off-bg); }
  .msg { color:var(--no); font-size:12px; }
  .features { display:flex; flex-wrap:wrap; gap:6px; }
  .chip { font-size:12px; padding:2px 8px; border-radius:6px; border:1px solid var(--line); color:var(--muted); background:#fafbfc; }
  .chip.on { color:var(--text); border-color:#cfe0ff; background:#f0f5ff; }
  .chip:not(.on) { border-style:dashed; background:transparent; }
  .actions { display:flex; gap:8px; margin-top:auto; }
  a.btn, button { padding:6px 14px; border-radius:7px; border:1px solid var(--line); background:#fff; color:var(--text);
                  text-decoration:none; font-size:13px; cursor:pointer; white-space:nowrap; font-family:inherit; }
  a.btn.primary, button.primary { background:var(--accent); border-color:var(--accent); color:#fff; }
  a.btn:hover, button:hover { filter:brightness(.97); }
  button:disabled { opacity:.5; cursor:default; }
  footer { color:var(--muted); font-size:12px; margin-top:20px; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>jobdeck 管理頁</h1>
      <div class="sub" id="meta"></div>
    </div>
    <div class="head-right">
      <span class="sub" id="checked"></span>
      <button class="primary" id="refresh">重新檢查</button>
    </div>
  </header>
  <div class="grid" id="cards"></div>
  <footer>「登入」「開啟網站」會開在 jobdeck 的 Chrome，登入後 jobdeck 就能使用。帳號密碼只在網站上輸入，jobdeck 不會讀取。平台的啟用設定在 jobdeck.config.json。</footer>
</div>
<script>
const FEATURE_NAMES = { search: '搜尋', details: '職缺詳情', session: '登入檢查', apply: '代填應徵', coverLetters: '推薦信範本' };
let platforms = [];

function el(tag, attrs, text) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  return e;
}

function badgeFor(s) {
  if (!s) return el('span', { class: 'badge off' }, '未檢查');
  if (s.checking) return el('span', { class: 'badge unk' }, '檢查中…');
  if (s.error) return el('span', { class: 'badge no' }, '檢查失敗');
  if (s.loggedIn === true) return el('span', { class: 'badge ok' }, '已登入');
  if (s.loggedIn === false) return el('span', { class: 'badge no' }, '未登入');
  return el('span', { class: 'badge unk' }, '無法判斷');
}

function render(statuses) {
  const grid = document.getElementById('cards');
  grid.textContent = '';
  for (const p of platforms) {
    const s = statuses[p.id];
    const card = el('div', { class: 'card' + (p.enabled ? '' : ' disabled') });

    const top = el('div', { class: 'top' });
    const title = el('div');
    title.append(el('div', { class: 'name' }, p.name), el('div', { class: 'meta' }, p.status === 'stable' ? '穩定' : '實驗中'));
    top.append(title, p.enabled ? badgeFor(s) : el('span', { class: 'badge off' }, '未啟用'));
    card.append(top);

    // 只有出錯或無法判斷時才顯示說明，正常狀態看標籤就夠了
    if (p.enabled && s && (s.error || s.loggedIn === null && s.message)) card.append(el('div', { class: 'msg' }, s.error || s.message));

    const feat = el('div', { class: 'features' });
    for (const [k, label] of Object.entries(FEATURE_NAMES)) {
      if (!(k in p.features)) continue;
      feat.append(el('span', { class: 'chip' + (p.features[k] ? ' on' : ''), title: p.features[k] ? '已支援' : '尚未支援' }, label));
    }
    card.append(feat);

    const act = el('div', { class: 'actions' });
    const loggedIn = s && s.loggedIn === true;
    act.append(el('a', { class: 'btn' + (loggedIn ? '' : ' primary'), href: p.loginUrl, target: '_blank', rel: 'noopener' }, loggedIn ? '重新登入' : '登入'));
    act.append(el('a', { class: 'btn', href: p.siteUrl, target: '_blank', rel: 'noopener' }, '開啟網站'));
    if (p.enabled) {
      const b = el('button', {}, '重新檢查');
      b.onclick = () => check([p.id]);
      act.append(b);
    }
    card.append(act);
    grid.append(card);
  }
}

const statuses = {};
async function check(ids) {
  for (const id of ids) statuses[id] = { checking: true };
  render(statuses);
  document.getElementById('refresh').disabled = true;
  try {
    const res = await fetch('/api/status?platforms=' + encodeURIComponent(ids.join(',')));
    const data = await res.json();
    Object.assign(statuses, data.statuses);
    document.getElementById('checked').textContent = '最後檢查：' + new Date().toLocaleTimeString('zh-TW');
  } catch (e) {
    for (const id of ids) statuses[id] = { error: '連不到 jobdeck（MCP server 可能已經關閉）' };
  }
  document.getElementById('refresh').disabled = false;
  render(statuses);
}

async function init() {
  const data = await (await fetch('/api/platforms')).json();
  platforms = data.platforms;
  document.getElementById('meta').textContent = 'jobdeck-tw ' + data.version + '・Chrome 設定檔：' + data.profileDir;
  render(statuses);
  document.getElementById('refresh').onclick = () => check(platforms.filter(p => p.enabled).map(p => p.id));
  check(platforms.filter(p => p.enabled).map(p => p.id));
}
init();
</script>
</body>
</html>`;
}
