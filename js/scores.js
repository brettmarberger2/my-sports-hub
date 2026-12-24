/* Scores: every game played by every team this season, newest first, grouped by day. Tap a game for the box score and recap. */
async function viewScores({ q, mount, alive }) {
  let pick = q.team && TEAMS[q.team] ? q.team : 'all', days = 21;
  mount.innerHTML = '<div class="hero slim" style="margin-bottom:18px"><div class="tri"><span></span><span></span><span></span></div><h1>Scores</h1><p class="lede" style="margin:0">Every result this season, newest first. Tap a game for the box score, recap and highlights.</p></div>'
    + '<div class="seg nw-seg" id="scSeg"><button data-k="all">All teams</button>' + LIVE_KEYS.map(k => '<button data-k="' + k + '"><img src="' + esc(teamLogo(TEAMS[k])) + '" alt="" width="18" height="18" style="object-fit:contain">' + esc(TEAMS[k].nick) + '</button>').join('') + '</div><div id="scBody">' + spinner('Loading scores…') + '</div>';
  const stats = await Promise.all(LIVE_KEYS.map(async k => ({ k, t: TEAMS[k], gs: await timeout(safe(API.gameStatus(TEAMS[k]), null), 9000) })));
  if (!alive()) return;
  const all = stats.flatMap(({ k, t, gs }) => (gs?.games || []).filter(g => (g.state === 'post' && g.result) || g.state === 'in').filter(g => g.stype !== 1 || (gs.games || []).every(x => x.stype === 1)).map(g => ({ k, t, g: gs.live && gs.live.id === g.id ? gs.live : g }))).sort((a, b) => b.g.ts - a.g.ts);
  const rec = {}; [...all].reverse().forEach(x => { const r = rec[x.k] ||= { w: 0, l: 0 }; if (x.g.result === 'W') r.w++; else if (x.g.result === 'L') r.l++; x.rec = r.w + '-' + r.l; });
  const row = ({ t, g, rec: r }) => '<div class="screw" data-game="' + gameRef(t, g) + '" style="--c1:' + t.primary + '"><img src="' + teamLogo(t) + '" alt=""><span class="sn"><b>' + esc(t.nick) + '</b><span class="small muted">' + (g.home ? 'vs' : 'at') + ' ' + rkTag(g.oppRank) + esc(g.opp.short || g.opp.name) + (g.label && !/regular season|^week \d+$/i.test(g.label) ? ' · ' + esc(g.note || g.label) : '') + '</span></span><span class="ss">' + (g.state === 'in' ? '<span class="badge live">Live</span> <b>' + (g.ourScore ?? 0) + '–' + (g.oppScore ?? 0) + '</b><span class="small muted">' + esc(g.detail) + '</span>' : '<b class="' + (g.result === 'W' ? 'win' : 'loss') + '">' + g.result + ' ' + g.ourScore + '–' + g.oppScore + '</b><span class="small muted">' + (r ? 'Now ' + r : '') + '</span>') + '</span>' + (g.state === 'post' ? '<a class="tvlink ythl ytmini" href="' + esc(ytHighlightsUrl(g.home ? g.opp.name : t.name, g.home ? t.name : g.opp.name, g.date)) + '" target="_blank" rel="noopener" aria-label="Highlights">▶</a>' : '') + '</div>';
  const draw = () => {
    $$('#scSeg button').forEach(b => b.classList.toggle('on', b.dataset.k === pick));
    history.replaceState(history.state, '', pick === 'all' ? '#/scores' : '#/scores?team=' + pick); NAV.cur = location.hash;
    const list = all.filter(x => pick === 'all' || x.k === pick), cutoff = Date.now() - days * 864e5, shown = pick === 'all' ? list.filter(x => x.g.ts > cutoff) : list;
    if (!list.length) { $('#scBody').innerHTML = '<div class="card muted">No games played yet.</div>'; return; }
    const groups = []; shown.forEach(x => { const d = new Date(x.g.date).toDateString(), last = groups[groups.length - 1]; if (last && last.d === d) last.items.push(x); else groups.push({ d, date: x.g.date, items: [x] }); });
    const dayTxt = iso => { const diff = Math.round((new Date(new Date().toDateString()) - new Date(new Date(iso).toDateString())) / 864e5); return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : fmtDate(iso, { weekday: 'long', month: 'short', day: 'numeric' }); };
    $('#scBody').innerHTML = groups.map(gr => '<div class="scday"><h4 class="qv-h">' + esc(dayTxt(gr.date)) + '</h4>' + gr.items.map(row).join('') + '</div>').join('')
      + (pick === 'all' && shown.length < list.length ? '<button class="btn" id="scMore" style="margin-top:12px">Show older games</button>' : '')
      + (pick !== 'all' ? '<a class="btn small" style="margin-top:12px" href="#/team/' + pick + '/season">' + esc(TEAMS[pick].nick) + ' season summary ›</a>' : '');
    $('#scMore')?.addEventListener('click', () => { days += 30; draw(); });
  };
  $('#scSeg').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { pick = b.dataset.k; draw(); } });
  draw();
}

/* ---------- Season tab: the whole season on one page ---------- */
async function tabSeason(t, { mount, alive }) {
  mount.innerHTML = '<div class="card">' + spinner('Building the season summary…') + '</div>';
  const [gs, info, pic] = await Promise.all([safe(API.gameStatus(t), null), safe(API.team(t), null), safe(API.picture(t), null)]);
  if (!alive()) return;
  const games = gs?.games || [], real = games.some(g => g.stype !== 1);
  const played = games.filter(g => g.state === 'post' && g.result && (g.stype !== 1 || !real));
  if (!played.length) { mount.innerHTML = '<div class="card muted">No games played yet this season.</div>'; return; }
  const unit = t.sport === 'baseball' ? 'runs' : 'points', W = l => l.filter(g => g.result === 'W').length, L = l => l.filter(g => g.result === 'L').length, rec = l => W(l) + '-' + L(l);
  const avg = (l, f) => l.length ? (l.reduce((s, g) => s + f(g), 0) / l.length).toFixed(1) : '—';
  const reg = played.filter(g => g.stype !== 3), post = played.filter(g => g.stype === 3);
  const home = played.filter(g => g.home && !g.neutral), away = played.filter(g => !g.home && !g.neutral), neutral = played.filter(g => g.neutral);
  const ranked = played.filter(g => g.oppRank), close = played.filter(g => Math.abs(g.ourScore - g.oppScore) <= (t.sport === 'football' ? 8 : t.sport === 'baseball' ? 1 : 5));
  const last10 = played.slice(-10);
  let streak = ''; { let n = 0; const r = played[played.length - 1].result; for (let i = played.length - 1; i >= 0 && played[i].result === r; i--) n++; streak = r + n; }
  const tiles = [['Record', rec(played)], ['Home', rec(home)], ['Away', rec(away)], ...(neutral.length ? [['Neutral', rec(neutral)]] : []), ...(t.college ? [['Vs ranked', ranked.length ? rec(ranked) : '0-0']] : []), ['Close games', rec(close)], ['Last 10', rec(last10)], ['Streak', streak], [unit === 'runs' ? 'Runs per game' : 'Points per game', avg(played, g => g.ourScore)], ['Allowed per game', avg(played, g => g.oppScore)]];
  const months = []; played.forEach(g => { const m = fmtDate(g.date, { month: 'long' }), cur = months[months.length - 1]; if (cur && cur.m === m) cur.g.push(g); else months.push({ m, g: [g] }); });
  const margin = g => g.ourScore - g.oppScore, link = g => '<a href="javascript:void(0)" data-game="' + gameRef(t, g) + '">' + g.result + ' ' + g.ourScore + '–' + g.oppScore + ' ' + (g.home ? 'vs' : 'at') + ' ' + esc(g.opp.short || g.opp.name) + '</a> <span class="dim">' + esc(fmtDate(g.date, { month: 'short', day: 'numeric' })) + '</span>';
  const best = played.filter(g => g.result === 'W').sort((a, b) => (b.oppRank ? 30 - b.oppRank : 0) + margin(b) / 3 - ((a.oppRank ? 30 - a.oppRank : 0) + margin(a) / 3)).slice(0, 3);
  const worst = played.filter(g => g.result === 'L').sort((a, b) => margin(a) - margin(b)).slice(0, 3);
  const upcoming = games.filter(g => g.state === 'pre' && g.stype !== 1).slice(0, 5);
  mount.innerHTML = '<div class="card"><h3>' + esc(seasonLabel(t, seasonStartYear(t))) + ' season by the numbers</h3><div class="oddsrow">' + tiles.map(([l, v]) => '<div><b>' + esc(v) + '</b><span>' + esc(l) + '</span></div>').join('') + '</div>' + (post.length ? '<p class="small" style="margin:8px 0 0">Regular season ' + rec(reg) + ' · postseason ' + rec(post) + '</p>' : '') + '</div>'
    + '<div class="card brief" id="seBrief" style="margin-top:18px">' + spinner('Catching you up…') + '</div><div class="split" style="margin-top:18px"><div class="stack">'
    + '<div class="card"><h3>Month by month</h3><div class="table-wrap"><table class="data"><thead><tr><th class="stk">Month</th><th class="num">W-L</th><th class="num">For</th><th class="num">Against</th></tr></thead><tbody>' + months.map(m => '<tr><td class="stk">' + esc(m.m) + '</td><td class="num"><b>' + rec(m.g) + '</b></td><td class="num">' + avg(m.g, g => g.ourScore) + '</td><td class="num">' + avg(m.g, g => g.oppScore) + '</td></tr>').join('') + '</tbody></table></div></div>'
    + '<div class="card"><h3>Best wins</h3><ul class="brief-list">' + (best.map(g => '<li>' + link(g) + (g.oppRank ? ' <span class="badge">vs #' + g.oppRank + '</span>' : '') + '</li>').join('') || '<li class="muted">None yet.</li>') + '</ul><h3 style="margin-top:14px">Toughest losses</h3><ul class="brief-list">' + (worst.map(g => '<li>' + link(g) + '</li>').join('') || '<li class="muted">None. Unbeaten so far.</li>') + '</ul></div>'
    + '<div class="card"><h3>Every game</h3>' + resultsListHtml(t, played, { limit: 200 }) + '</div>'
    + '</div><div class="stack"><div class="card"><h3>Stars of the season</h3><div id="seStars">' + spinner('Loading leaders…') + '</div><a class="btn small" style="margin-top:10px" href="#/team/' + t.key + '/stats">Full player stats ›</a></div>'
    + (upcoming.length ? '<div class="card"><h3>Still to play</h3><div class="upl">' + upcoming.map(g => agendaRow({ t, g })).join('') + '</div></div>' : '')
    + (pic?.headline ? '<div class="card"><h3>' + (t.college ? 'Standing and rankings' : 'Playoff picture') + '</h3><div class="brief-pic tone-' + pic.tone + '"><b>' + esc(pic.headline) + '</b> · ' + esc(pic.sub || '') + '</div><a class="btn small" style="margin-top:10px" href="#/team/' + t.key + '/picture">Full standings ›</a></div>' : '')
    + '</div></div>';
  fillPreviewLines(mount);
  renderBrief(t, $('#seBrief'), alive).catch(() => { if ($('#seBrief')) $('#seBrief').remove(); });
  starsHtml(t, null).then(h => { if (alive() && $('#seStars')) $('#seStars').innerHTML = h; });
}
