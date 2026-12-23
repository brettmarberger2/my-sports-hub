/* Small helpers: escaping, cached fetch, formatting */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const _mem = new Map();
const _inflight = new Map();
/** Fetch JSON with in-memory + localStorage caching. ttl in seconds. */
async function getJSON(url, ttl = 120, opts = {}) {
  const now = Date.now();
  const m = _mem.get(url);
  if (m && now - m.t < ttl * 1000) return m.v;
  if (!opts.noStore && ttl >= 1800) {
    try {
      const raw = localStorage.getItem('ph:' + url);
      if (raw) { const o = JSON.parse(raw); if (now - o.t < ttl * 1000) { _mem.set(url, o); return o.v; } }
    } catch (e) { /* storage unavailable */ }
  }
  if (_inflight.has(url)) return _inflight.get(url);
  const p = fetch(url).then(async r => {
    if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
    const v = await r.json();
    const o = { t: Date.now(), v };
    _mem.set(url, o);
    if (!opts.noStore && ttl >= 1800) { try { const s = JSON.stringify(o); if (s.length < 400000) localStorage.setItem('ph:' + url, s); } catch (e) { /* quota */ } }
    return v;
  }).finally(() => _inflight.delete(url));
  _inflight.set(url, p);
  return p;
}
const safe = (p, fallback = null) => p.catch(e => { console.warn(e); return fallback; });
/** Resolve to `fallback` if `p` takes longer than `ms`, so one slow feed can't hold up a whole page. */
const timeout = (p, ms, fallback = null) => Promise.race([p, new Promise(r => setTimeout(() => r(fallback), ms))]);

const money = n => {
  if (n == null || isNaN(n)) return '—';
  const a = Math.abs(n);
  if (a >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(n / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M`;
  if (a >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${n}`;
};
const fmtDate = (iso, o = { month: 'short', day: 'numeric', year: 'numeric' }) => (iso ? new Date(iso).toLocaleDateString('en-US', o) : '');
const fmtDay = iso => (iso ? new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : '');
const fmtTime = iso => (iso ? new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '');
const ago = iso => {
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
};
const ord = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const pct = (w, l, t = 0) => { const g = w + l + t; return g ? ((w + t / 2) / g) : 0; };
const fmtPct = v => v.toFixed(3).replace(/^0/, '');
const sum = (a, f = x => x) => a.reduce((s, x) => s + (+f(x) || 0), 0);
const uniq = a => [...new Set(a)];
const groupBy = (a, f) => a.reduce((m, x) => { (m[f(x)] ||= []).push(x); return m; }, {});
const debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const httpsify = u => (u ? u.replace(/^http:/, 'https:') : u);
const fmtInt = n => (n == null || isNaN(n) ? '—' : Number(n).toLocaleString('en-US'));
/** Run fn over items with limited concurrency, preserving order. */
async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }));
  return out;
}

function recordStr(t, w, l, tie) { return t.recordFmt === 'wlt' && tie ? `${w}-${l}-${tie}` : `${w}-${l}`; }

const spinner = (msg = 'Loading live data…') => `<div class="loading"><span class="spin"></span>${esc(msg)}</div>`;
const errBox = (msg = 'This data is not available right now.') => `<div class="errbox">${esc(msg)}</div>`;

/** Simple toast */
function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2600);
}

/** Sortable table helper: click headers to sort. cols: [{key,label,num?,fmt?,cls?}] */
function renderTable(id, cols, rows, opts = {}) {
  const state = (renderTable.state ||= {});
  const st = (state[id] ||= { key: opts.sortKey ?? null, dir: opts.sortDir ?? 1 });
  st.cols = cols; st.rows = rows; st.opts = opts;
  let data = rows.slice();
  if (st.key != null) {
    const col = cols.find(c => c.key === st.key);
    const val = r => (col.sortVal ? col.sortVal(r) : r[col.key]);
    data.sort((a, b) => {
      const x = val(a), y = val(b);
      if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1;
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })) * st.dir;
    });
  }
  // The identifying column (player / team / opponent) stays pinned on the left while the stats scroll sideways.
  const stick = opts.sticky ?? (['name', 'opp', 'teamName'].find(k => cols.some(c => c.key === k)) || cols[0]?.key);
  const cls = c => `${c.num ? 'num' : ''} ${c.cls || ''} ${c.key === stick ? 'stk' : ''} ${st.key === c.key ? 'sorted' : ''}`;
  const head = cols.map(c => `<th class="${cls(c)} sortable ${st.key === c.key ? (st.dir > 0 ? 'asc' : 'desc') : ''}" data-sort="${c.key}" data-table="${id}">${esc(c.label)}</th>`).join('');
  const body = data.map(r => `<tr ${opts.rowAttr ? opts.rowAttr(r) : ''} class="${opts.rowClass ? opts.rowClass(r) : ''}">${cols.map(c => `<td class="${cls(c)}">${c.fmt ? c.fmt(r) : esc(r[c.key] ?? '')}</td>`).join('')}</tr>`).join('');
  return `<div class="table-wrap"><table class="data" id="${id}"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}
document.addEventListener('click', e => {
  const th = e.target.closest('th.sortable');
  if (!th) return;
  const id = th.dataset.table, key = th.dataset.sort, st = renderTable.state[id];
  st.dir = st.key === key ? -st.dir : 1; st.key = key;
  const wrap = document.getElementById(id)?.closest('.table-wrap');
  if (wrap) { const scroll = wrap.scrollLeft; wrap.outerHTML = renderTable(id, st.cols, st.rows, st.opts); const nw = document.getElementById(id)?.closest('.table-wrap'); if (nw) nw.scrollLeft = scroll; }
});

/* ---------- Where to watch: network name → where it streams ---------- */
const WATCH = [
  [/^(ESPN+?|ESPN2|ESPNU|ESPNEWS|SEC ?Network|SECN|ACC ?Network|ACCN|ABC|Disney+?|Hulu)$/i, 'https://www.espn.com/watch'],
  [/peacock|^NBC$|NBC Sports|NBCSN/i, 'https://www.peacocktv.com/sports'],
  [/^(FOX|FS1|FS2|FOX Sports|FOX Deportes)$/i, 'https://www.foxsports.com/live'],
  [/^(BTN|Big Ten Network|B1G+?)$/i, 'https://www.bigtenplus.com'],
  [/^(CBS|CBSSN|CBS Sports Network|Paramount+?)$/i, 'https://www.paramountplus.com/live-tv/'],
  [/^(TNT|TBS|truTV|TNT Sports|Max)$/i, 'https://www.max.com'],
  [/prime|amazon/i, 'https://www.primevideo.com'], [/netflix/i, 'https://www.netflix.com'], [/apple/i, 'https://tv.apple.com'],
  [/NBA ?TV|League Pass/i, 'https://www.nba.com/watch'], [/NFL ?Network|NFL+/i, 'https://www.nfl.com/plus/'], [/MLB ?Network|MLB.TV/i, 'https://www.mlb.com/tv'],
  [/DAZN/i, 'https://www.dazn.com'], [/^YES/i, 'https://www.yesnetwork.com'], [/NBCSP|NBC Sports Philadelphia/i, 'https://www.nbcsportsphiladelphia.com/watch'],
  [/Fubo/i, 'https://www.fubo.tv'], [/Sling/i, 'https://www.sling.com'], [/YouTube/i, 'https://tv.youtube.com'],
];
const watchUrl = tv => (WATCH.find(([re]) => re.test(tv)) || [])[1] || `https://www.google.com/search?q=${encodeURIComponent('watch ' + tv + ' live stream')}`;
/** "📺 Peacock ↗" linking to where the network streams. Empty when the game has no listed broadcaster. */
const watchLink = (tv, label = '') => (tv ? `<a class="tvlink" href="${esc(watchUrl(tv))}" target="_blank" rel="noopener" title="Where to watch">📺 ${label ? esc(label) + ' ' : ''}${esc(tv)} ↗</a>` : '');

/** YouTube search for a finished game's highlight reel, e.g. "Arkansas Razorbacks vs Indiana Hoosiers highlights Nov 17 2026". */
const ytHighlightsUrl = (awayName, homeName, date) => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(`${awayName} vs ${homeName} highlights ${fmtDate(date, { month: 'short', day: 'numeric', year: 'numeric' })}`);
const ytLink = (awayName, homeName, date, label = 'YouTube highlights') => `<a class="tvlink ythl" href="${esc(ytHighlightsUrl(awayName, homeName, date))}" target="_blank" rel="noopener">▶ ${esc(label)} ↗</a>`;

/** "#20" tag for a ranked college team; empty otherwise. */
const rkTag = n => (n ? `<span class="rk">#${n}</span>` : '');
/** Every game played this season, newest first: date, opponent (with rank), result, box score, highlights. */
function resultsListHtml(t, played, { limit = 12 } = {}) {
  if (!played.length) return '';
  const rows = [...played].reverse().slice(0, limit).map(g => `<div class="resrow" data-game="${gameRef(t, g)}">
      <span class="rd">${esc(fmtDate(g.date, { month: 'short', day: 'numeric' }))}</span>
      <span class="ro"><img src="${esc(g.opp.logo)}" alt="" onerror="this.style.visibility='hidden'"><span>${g.home ? 'vs' : '@'} ${rkTag(g.oppRank)}${esc(g.opp.short || g.opp.name)}</span></span>
      <b class="rr ${g.result === 'W' ? 'w' : g.result === 'L' ? 'l' : ''}">${esc(g.result || '')} ${g.ourScore}–${g.oppScore}</b>
      <span class="rl"><span class="dim small">Box score ›</span>${ytLink(g.home ? g.opp.name : t.name, g.home ? t.name : g.opp.name, g.date, 'Highlights')}</span>
    </div>`).join('');
  return `<h4 style="margin-top:16px">Results <span class="dim">${played.filter(g => g.result === 'W').length}-${played.filter(g => g.result === 'L').length}</span></h4><div class="reslist">${rows}</div>${played.length > limit ? `<a class="small" href="#/team/${t.key}/schedule">All ${played.length} results ›</a>` : ''}`;
}

/** True when a game is a fresh final: it started within the last `hours` hours. */
function justFinished(g, hours = 24) { return !!g && g.state === 'post' && g.result != null && Date.now() - (g.ts || new Date(g.date).getTime()) < hours * 3600e3; }
/** "Today", "Last night", "Yesterday" or the weekday a game was played. */
function playedTxt(iso) {
  const d = new Date(iso), n = new Date(), day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), diff = Math.round((day(n) - day(d)) / 864e5);
  return diff <= 0 ? (d.getHours() >= 17 ? 'Tonight' : 'Today') : diff === 1 ? (d.getHours() >= 17 ? 'Last night' : 'Yesterday') : d.toLocaleDateString('en-US', { weekday: 'long' });
}

/** Every team's games in one agenda: live, fresh finals (48h), then what's coming (next 14 days, plus each team's next game however far off). */
function agenda(stats, { days = 14, max = 14 } = {}) {
  const now = Date.now(), live = [], finals = [], next = [];
  stats.forEach(({ t, gs, pic }) => {
    if (!gs) return;
    if (gs.live) live.push({ t, g: gs.live });
    if (!gs.live && justFinished(gs.last, 48)) finals.push({ t, g: gs.last });
    if (pic?.offseason) return;
    const up = (gs.games || []).filter(g => g.state === 'pre' && g.stype !== 1 && g.ts > now - 3 * 3600e3 && (!gs.live || g.id !== gs.live.id));
    up.slice(0, 3).forEach((g, i) => { if (i === 0 || g.ts < now + days * 864e5) next.push({ t, g, first: i === 0 }); });
  });
  finals.sort((a, b) => b.g.ts - a.g.ts); next.sort((a, b) => a.g.ts - b.g.ts);
  const firsts = next.filter(x => x.first), rest = next.filter(x => !x.first).slice(0, Math.max(0, max - firsts.length));
  return { live, finals, next: [...firsts, ...rest].sort((a, b) => a.g.ts - b.g.ts), off: stats.filter(s => s.pic?.offseason).map(s => s.t) };
}
/** One upcoming-game row: day, both logos, opponent, time, TV and the betting line. */
function agendaRow({ t, g }) {
  return '<a class="uprow" href="javascript:void(0)" data-game="' + gameRef(t, g) + '"><span class="ud"><b>' + esc(fmtDate(g.date, { weekday: 'short' })) + '</b>' + esc(fmtDate(g.date, { month: 'short', day: 'numeric' })) + '</span><img src="' + teamLogo(t) + '" alt=""><span class="uv">' + (g.home ? 'vs' : '@') + '</span><img src="' + esc(g.opp.logo) + '" alt="" onerror="this.style.visibility=\'hidden\'"><span class="un"><b>' + esc(t.nick) + '</b> ' + (g.home ? 'vs' : 'at') + ' ' + rkTag(g.oppRank) + esc(g.opp.name) + '<span class="small muted" title="' + esc(g.venue || '') + '"><span data-odds="' + gameRef(t, g) + '"></span></span></span><span class="ut">' + (g.tbd ? 'Time TBD' : esc(fmtTime(g.date))) + (g.tv ? '<span class="small muted">' + esc(g.tv) + '</span>' : '') + '</span></a>';
}
