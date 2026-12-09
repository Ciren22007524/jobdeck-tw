/** 管理頁的 HTML（單一檔案，不依賴外部資源） */
export function dashboardHtml(): string {
    return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<title>jobdeck 管理頁</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  :root { --bg:#f6f7f9; --card:#fff; --text:#1d2129; --muted:#6b7280; --line:#e5e7eb;
          --ok:#15803d; --ok-bg:#dcfce7; --no:#b91c1c; --no-bg:#fee2e2; --unk:#92400e; --unk-bg:#fef3c7; --off:#6b7280; --off-bg:#f3f4f6; --accent:#2563eb; }
  * { box-sizing:border-box; }
  body { margin:0; font:15px/1.5 system-ui,-apple-system,"Segoe UI","Noto Sans TC","Microsoft JhengHei",sans-serif; background:var(--bg); color:var(--text); }
  header { padding:24px 32px 8px; display:flex; align-items:baseline; gap:16px; flex-wrap:wrap; }
  h1 { font-size:22px; margin:0; }
  .sub { color:var(--muted); font-size:13px; }
  main { padding:8px 32px 32px; }
  table { width:100%; border-collapse:collapse; background:var(--card); border:1px solid var(--line); border-radius:10px; overflow:hidden; }
  th, td { padding:12px 14px; text-align:left; border-bottom:1px solid var(--line); vertical-align:middle; }
  th { font-size:12px; color:var(--muted); font-weight:600; background:#fafafa; }
  tr:last-child td { border-bottom:none; }
  .name { font-weight:600; }
  .id { color:var(--muted); font-size:12px; }
  .badge { display:inline-block; padding:2px 10px; border-radius:999px; font-size:13px; font-weight:600; white-space:nowrap; }
  .ok { color:var(--ok); background:var(--ok-bg); } .no { color:var(--no); background:var(--no-bg); }
  .unk { color:var(--unk); background:var(--unk-bg); } .off { color:var(--off); background:var(--off-bg); }
  .msg { color:var(--muted); font-size:12px; margin-top:4px; max-width:420px; }
  .features { font-size:13px; }
  .features span { display:inline-block; margin:1px 6px 1px 0; }
  a.btn, button { display:inline-block; padding:6px 12px; border-radius:6px; border:1px solid var(--line); background:#fff; color:var(--text);
                  text-decoration:none; font-size:13px; cursor:pointer; margin-right:6px; }
  a.btn.primary, button.primary { background:var(--accent); border-color:var(--accent); color:#fff; }
  button:disabled { opacity:.5; cursor:default; }
  .bar { display:flex; gap:8px; align-items:center; margin:0 0 12px; }
  .note { color:var(--muted); font-size:12px; margin-top:14px; }
</style>
</head>
<body>
<header>
  <h1>jobdeck 管理頁</h1>
  <span class="sub" id="meta"></span>
</header>
<main>
  <div class="bar">
    <button class="primary" id="refresh">重新檢查全部登入狀態</button>
    <span class="sub" id="checked"></span>
  </div>
  <table>
    <thead><tr><th>平台</th><th>啟用</th><th>登入狀態</th><th>功能</th><th></th></tr></thead>
    <tbody id="rows"></tbody>
  </table>
  <p class="note">這個頁面開在 jobdeck 的 Chrome 裡，點「登入」「開啟網站」會用同一個瀏覽器設定檔，登入後 jobdeck 就能使用。
  帳號密碼只在網站上輸入，jobdeck 不會讀取。啟用與否在專案的 jobdeck.config.json 設定。</p>
</main>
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
  const tbody = document.getElementById('rows');
  tbody.textContent = '';
  for (const p of platforms) {
    const s = statuses[p.id];
    const tr = el('tr');
    const name = el('td'); name.append(el('div', { class: 'name' }, p.name), el('div', { class: 'id' }, p.id + ' · ' + (p.status === 'stable' ? '穩定' : '實驗中')));
    const enabled = el('td'); enabled.append(el('span', { class: 'badge ' + (p.enabled ? 'ok' : 'off') }, p.enabled ? '已啟用' : '未啟用'));
    const st = el('td'); st.append(badgeFor(p.enabled ? s : null));
    const msg = s && (s.error || s.message);
    if (p.enabled && msg) st.append(el('div', { class: 'msg' }, msg));
    const feat = el('td', { class: 'features' });
    for (const [k, label] of Object.entries(FEATURE_NAMES)) {
      if (!(k in p.features)) continue;
      feat.append(el('span', {}, (p.features[k] ? '✅ ' : '⬜ ') + label));
    }
    const act = el('td');
    act.append(el('a', { class: 'btn primary', href: p.loginUrl, target: '_blank', rel: 'noopener' }, '登入'));
    act.append(el('a', { class: 'btn', href: p.siteUrl, target: '_blank', rel: 'noopener' }, '開啟網站'));
    if (p.enabled) {
      const b = el('button', {}, '重新檢查');
      b.onclick = () => check([p.id]);
      act.append(b);
    }
    tr.append(name, enabled, st, feat, act);
    tbody.append(tr);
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
  document.getElementById('meta').textContent = 'jobdeck-tw ' + data.version + '｜Chrome profile：' + data.profileDir;
  render(statuses);
  document.getElementById('refresh').onclick = () => check(platforms.filter(p => p.enabled).map(p => p.id));
  check(platforms.filter(p => p.enabled).map(p => p.id));
}
init();
</script>
</body>
</html>`;
}
