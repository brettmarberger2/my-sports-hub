/* Title race: ESPN's season odds for every team, plus the Big Ten / College Football Playoff picture for IU football. */

/** Season projections from ESPN's FPI / BPI. Updated by ESPN about once a day. */
async function seasonOdds(t) {
  if (t.mlbId) return null;
  const d = new Date(), start = t.sport === 'football' && d.getMonth() < 2 ? d.getFullYear() - 1 : seasonStartYear(t);
  const j = await safe(getJSON(ESPN.core(t) + '/seasons/' + espnSeason(t, start) + '/powerindex/' + t.espnId, 900), null);
  const list = j?.predictives || j?.stats; if (!list) return null;
  const st = n => list.find(x => x.name === n), val = n => { const x = st(n); return x && x.value != null && x.displayValue ? x : null; };
  const rec = (w, l) => (val(w) && val(l) ? Math.round(val(w).value) + '-' + Math.round(val(l).value) : '');
  const p = n => val(n)?.displayValue || '';
  const tiles = (t.key === 'iufb' ? [['Make the CFP', p('probmakeplayoffs')], ['Win the Big Ten', p('probwinconf')], ['Win out', p('probwinout')], ['National title', p('probwintitle')]]
    : t.key === 'iubb' ? [['Projected record', rec('projtotalwins', 'projtotallosses')], ['Projected Big Ten', rec('projconfwins', 'projconflosses')], ['BPI rank', p('bpirank')], ['Win or share Big Ten', p('chancewinconfortie')]]
    : t.league === 'nfl' ? [['Projected record', rec('projectedw', 'projectedl')], ['Make the playoffs', p('probmakeplayoffs')], ['Win the division', p('probwindiv')], ['Super Bowl', p('probwintitle')]]
    : [['Projected record', rec('projectedw', 'projectedl')], ['Make the playoffs', p('probmakeplayoffs')], ['Top-6 seed', p('top6seed')], ['NBA title', p('probwintitle')]]).filter(x => x[1]);
  return tiles.length ? { tiles, updated: j.lastUpdated, model: t.sport === 'football' ? 'FPI' : 'BPI' } : null;
}
function oddsTilesHtml(o) {
  return o ? '<div class="oddsrow">' + o.tiles.map(([l, v]) => '<div><b>' + esc(v) + '</b><span>' + esc(l) + '</span></div>').join('') + '</div><div class="dim small oddsnote">ESPN ' + o.model + ', as of ' + esc(new Date(o.updated).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + '</div>' : '';
}

/** Published clinching paths. Each step is a game and the team that has to win it; the page checks them off live. */
const CLINCH = {
  iufb: [{ until: '2026-11-30T08:00:00Z', title: 'How IU makes the Big Ten championship game', note: 'All four have to happen. Scenario from ESPN Research.', src: 'https://www.espn.com/college-football/story/_/id/50583399/conference-title-game-clinching-scenarios-week-13',
    steps: [['401858538', '84', 'Indiana beats Purdue'], ['401858536', '2294', 'Iowa beats Nebraska'], ['401858543', '30', 'USC beats UCLA'], ['401858541', '264', 'Washington beats Oregon']] }],
};
const cfbBoard = async () => ((await safe(getJSON(ESPN.site(TEAMS.iufb) + '/scoreboard?groups=80&limit=400', 20), null))?.events || []).map(e => {
  const c = e.competitions[0], s = c.status.type;
  return { id: String(e.id), date: e.date, state: s.state, detail: s.shortDetail, teams: c.competitors.map(x => ({ id: String(x.team.id), abbr: x.team.abbreviation, short: x.team.shortDisplayName || x.team.abbreviation, score: +x.score || 0, win: !!x.winner })) };
});
function cfbLine(g, id) {
  if (!g) return { txt: 'No game this week', cls: 'dim' };
  const a = g.teams.find(x => x.id === id), b = g.teams.find(x => x.id !== id);
  if (g.state === 'pre') return { txt: 'vs ' + b.short + ' · ' + whenShort(g.date), cls: 'dim' };
  if (g.state === 'in') return { txt: '<span class="badge live">Live</span> ' + a.score + '–' + b.score + ' vs ' + esc(b.short) + ' · ' + esc(g.detail), cls: a.score >= b.score ? 'win' : 'loss', html: true };
  return { txt: (a.win ? 'W ' : 'L ') + a.score + '–' + b.score + ' vs ' + b.short, cls: a.win ? 'win' : 'loss' };
}
/* ---------- College Football Playoff (IU football) ---------- */
/** 2026-27 playoff calendar (ET). */
const CFP_DATES = [
  ['2026-12-01T19:00:00-05:00', 'Final rankings before the title games', 'Tue, Dec 1 · 7 PM ET · ESPN'],
  ['2026-12-05T20:00:00-05:00', 'Big Ten championship game', 'Sat, Dec 5 · 8 PM ET'],
  ['2026-12-06T12:00:00-05:00', 'Selection Day: the 12-team bracket is set', 'Sun, Dec 6 · 12 PM ET · ESPN'],
  ['2026-12-19T23:00:00-05:00', 'First round, on the higher seed’s campus', 'Dec 18–19'],
  ['2027-01-01T23:00:00-05:00', 'Quarterfinals: Fiesta (Dec 30), Cotton, Peach and Rose (Jan 1)', 'Dec 30 – Jan 1'],
  ['2027-01-15T23:00:00-05:00', 'Semifinals: Orange (Jan 14) and Sugar (Jan 15)', 'Jan 14–15'],
  ['2027-01-25T23:00:00-05:00', 'National championship, Las Vegas', 'Mon, Jan 25'],
];
const cfpSeason = (now = new Date()) => { const m = now.getMonth() + 1; return (m >= 11 || m === 1) && !offFlag('iufb'); };
const CFP_P4 = { acc: 'ACC', big12: 'Big 12', big10: 'Big Ten', sec: 'SEC' }, CFP_G6 = ['american', 'usa', 'midam', 'mwest', 'pac12', 'belt'];
async function cfbConfMap() {
  const j = await safe(getJSON(ESPN_V2(TEAMS.iufb) + '/standings?level=3', 180), null), m = {};
  (j?.children || []).forEach(c => (c.standings?.entries || []).forEach(e => { m[String(e.team.id)] = String(c.abbreviation || '').toLowerCase(); }));
  return m;
}
/** Conference title games, keyed by conference name once the teams are known. */
async function cfbTitleGames() {
  const y = new Date().getMonth() < 2 ? new Date().getFullYear() - 1 : new Date().getFullYear();
  const j = await safe(getJSON(ESPN.site(TEAMS.iufb) + '/scoreboard?groups=80&limit=400&week=14&seasontype=2&dates=' + y, 60), null);
  return (j?.events || []).map(e => { const c = e.competitions[0]; return { id: String(e.id), date: e.date, state: c.status.type.state, detail: c.status.type.shortDetail, name: c.notes?.[0]?.headline || '', teams: c.competitors.map(x => ({ id: String(x.team.id), abbr: x.team.abbreviation, short: x.team.shortDisplayName || x.team.abbreviation, logo: x.team.logo || '', score: +x.score || 0, win: !!x.winner })) }; }).filter(g => /championship/i.test(g.name));
}
async function raceData(t) {
  const [odds, std, ranks, board, gs, titles, conf] = await Promise.all([seasonOdds(t), safe(collegeStandings(t), null), safe(collegeRanks(t), []), cfbBoard(), safe(API.gameStatus(t), null), cfbTitleGames(), cfbConfMap()]);
  const id = String(t.espnId), cfp = ranks.find(r => r.short === 'CFP') || null, ap = ranks.find(r => r.short === 'AP') || null;
  const b10 = titles.find(g => /big ten/i.test(g.name)) || null, b10set = !!b10 && b10.teams.every(x => +x.id > 0), inTitle = !!b10 && b10.teams.some(x => x.id === id);
  const post = (gs?.games || []).filter(g => g.stype === 3);
  const path = (CLINCH[t.key] || []).find(c => Date.now() < new Date(c.until)) || null;
  const steps = path ? path.steps.map(([gid, win, label]) => {
    const g = board.find(x => x.id === gid), w = g?.teams.find(x => x.id === win), x = g?.teams.find(y => y.id !== win), s = { gid, label, ic: '○', cls: '', note: g ? whenTxt(g.date) : '' };
    if (g?.state === 'post') Object.assign(s, { ic: w.win ? '✓' : '✗', cls: w.win ? 'ok' : 'no', note: 'Final ' + w.score + '–' + x.score });
    else if (g?.state === 'in') Object.assign(s, { ic: '●', cls: 'live', note: (w.score > x.score ? 'Leading ' : w.score < x.score ? 'Trailing ' : 'Tied ') + w.score + '–' + x.score + ' · ' + g.detail });
    return s;
  }) : [];
  const done = steps.length && steps.every(s => s.cls === 'ok'), dead = steps.some(s => s.cls === 'no');
  return { t, id, odds, std, us: std?.us, ranks, cfp, ap, board, gs, titles, conf, b10, b10set, inTitle: inTitle || (!b10set && done), path, steps, done, dead: b10set ? !inTitle : dead, post };
}
/** Path 1: the Big Ten title, which is an automatic bid. */
function b10Box(d) {
  if (d.post.length || !d.us) return '';
  const opp = d.b10?.teams.find(x => x.id !== d.id && +x.id > 0), when = d.b10 ? whenTxt(d.b10.date) : '';
  const n = d.steps.filter(s => s.cls === 'ok').length;
  let h = '<div class="racehd">Path 1: win the Big Ten ' + (d.inTitle ? '<span class="badge good">In the title game</span>' : d.dead ? '<span class="badge bad">' + (d.b10set ? 'Not in the title game' : 'Path closed') + '</span>' : d.steps.length ? '<span class="badge">' + n + ' of ' + d.steps.length + ' done</span>' : '') + '</div>';
  h += '<p class="small" style="margin:0 0 8px">The Big Ten champion gets an automatic bid. ' + (d.inTitle ? '<b>IU plays ' + (opp ? esc(opp.short) : 'for the Big Ten title') + (when ? ' · ' + esc(when) : '') + '.</b> Win and IU is in the playoff.' : d.b10set ? d.b10.teams.map(x => esc(x.short)).join(' and ') + ' play for the title, so IU needs an at-large bid.' : 'The top two in the standings play for it. IU is <b>' + esc(d.us.conf) + '</b>, ' + ord(d.us.divRank) + '.') + '</p>';
  if (d.inTitle && d.b10 && d.b10set) h += '<a class="btn small primary" style="--team:#990000;margin-bottom:8px" href="javascript:void(0)" data-game="espn|college-football|' + d.b10.id + '">Big Ten championship preview ›</a>';
  if (d.steps.length) h += '<div class="small muted" style="margin-bottom:6px;font-weight:700">To reach the title game, all four:</div><div class="racesteps">' + d.steps.map(s => '<div class="rs ' + s.cls + '" data-game="espn|college-football|' + s.gid + '"><span class="ic">' + s.ic + '</span><b>' + esc(s.label) + '</b><span class="small">' + esc(s.note) + '</span></div>').join('') + '</div><div class="dim small">Scenario from ESPN Research. <a href="' + esc(d.path.src) + '" target="_blank" rel="noopener">Every team’s scenarios ↗</a></div>';
  return '<div class="racebox">' + h + '</div>';
}
const cfpRow = (d, r, cut) => {
  const l = cfbLine(d.board.find(g => g.teams.some(x => x.id === r.id)), r.id), us = r.id === d.id, above = d.cfp?.us && r.rank < d.cfp.us.rank;
  return '<div class="cfprow' + (us ? ' us' : '') + (cut && r.rank === 12 ? ' cut' : '') + '"><span class="n">' + r.rank + '</span><img src="' + esc(r.logo) + '" alt="" onerror="this.style.visibility=\'hidden\'"><b>' + esc(r.name) + '</b><span class="small dim">' + esc(r.rec) + '</span><span class="small g ' + l.cls + '">' + (l.html ? l.txt : esc(l.txt)) + (above && l.cls === 'loss' && !l.html ? ' <span class="badge good">Helps IU</span>' : '') + '</span></div>';
};
/** Path 2: an at-large bid, and who around the cut line won or lost. */
function bubbleBox(d) {
  if (d.post.length || !d.cfp) return '';
  const u = d.cfp.us, hi = u ? Math.min(8, Math.max(1, u.rank - 5)) : 8, lo = Math.max(16, (u?.rank || 0) + 2);
  const moved = u?.prev && u.prev !== u.rank ? (u.prev < u.rank ? ', down from #' : ', up from #') + u.prev : '';
  return '<div class="racebox"><div class="racehd">Path 2: an at-large bid</div><p class="small" style="margin:0 0 8px">' + (u ? 'IU is <b>#' + u.rank + '</b> in the committee rankings' + moved + '. ' : 'IU is not in the committee rankings. ') + (u && u.rank > 12 ? 'Seven at-large spots go to the best teams that did not win a bid, so IU needs teams above it to lose.' : 'Seven at-large spots go to the best teams that did not win a bid.') + '</p>' + d.cfp.ranks.filter(r => r.rank >= hi && r.rank <= lo).map(r => cfpRow(d, r, true)).join('') + '<div class="dim small" style="margin-top:6px">Ranks are the committee’s latest. Results are this week’s. The line marks #12, and champions ranked below it can take spots.</div></div>';
}
/** If the committee's current ranking held: five automatic bids, seven at-large, seeded straight from the ranking. */
function cfpField(d) {
  if (!d.cfp) return null;
  const R = d.cfp.ranks, auto = [];
  Object.entries(CFP_P4).forEach(([ab, name]) => {
    const tg = d.titles.find(g => g.name.toLowerCase().includes(name.toLowerCase() + ' championship')), over = tg?.state === 'post' ? tg.teams.find(x => x.win) : null, known = tg && tg.teams.every(x => +x.id > 0);
    const x = over ? R.find(r => r.id === over.id) || { rank: 99, id: over.id, name: over.short, logo: over.logo, rec: '' } : R.find(r => d.conf[r.id] === ab && (!known || tg.teams.some(y => y.id === r.id)));
    if (x) auto.push({ ...x, bid: name });
  });
  const g6 = R.find(r => CFP_G6.includes(d.conf[r.id]));
  auto.push(g6 ? { ...g6, bid: 'Group of Six' } : { id: 'g6', name: 'Group of Six champion', logo: '', rec: '', rank: 99, bid: 'Group of Six' });
  const ids = new Set(auto.map(x => x.id)), nd = R.find(r => /notre dame/i.test(r.name) && r.rank <= 12);
  const large = []; if (nd && !ids.has(nd.id)) large.push(nd);
  for (const r of R) { if (auto.length + large.length >= 12) break; if (!ids.has(r.id) && !large.includes(r)) large.push(r); }
  const field = [...auto, ...large].sort((a, b) => a.rank - b.rank).map((x, i) => ({ ...x, seed: i + 1 })), inIds = new Set(field.map(x => x.id));
  return { field, out: R.filter(r => !inIds.has(r.id)).slice(0, 4), noG6: !g6 };
}
function bracketHtml(d) {
  const f = cfpField(d); if (!f || f.field.length < 12) return '';
  const S = n => f.field[n - 1], tm = (x, n) => '<div class="bt' + (x.id === d.id ? ' us' : '') + '"><span class="n">' + n + '</span>' + (x.logo ? '<img src="' + esc(x.logo) + '" alt="" onerror="this.style.visibility=\'hidden\'">' : '') + '<b>' + esc(x.name) + '</b>' + (x.bid ? '<span class="dim small">' + esc(x.bid) + '</span>' : '') + '</div>';
  const pair = (hi, lo, bye) => '<div class="bgame">' + tm(S(hi), hi) + tm(S(lo), lo) + '<div class="bnext small">Winner plays <b>#' + bye + ' ' + esc(S(bye).name) + '</b></div></div>';
  const pos = f.out.findIndex(x => x.id === d.id);
  return '<p class="small" style="margin:0 0 10px">' + (f.field.some(x => x.id === d.id) ? 'IU would be in as the <b>#' + f.field.find(x => x.id === d.id).seed + ' seed</b>.' : pos >= 0 ? 'IU would be out: <b>' + ['first', 'second', 'third', 'fourth'][pos] + ' team out</b>.' : 'IU would be out.') + '</p><div class="racehd">First-round byes</div><div class="byes">' + [1, 2, 3, 4].map(n => tm(S(n), n)).join('') + '</div><div class="racehd" style="margin-top:14px">First round</div><div class="bgrid">' + pair(8, 9, 1) + pair(5, 12, 4) + pair(7, 10, 2) + pair(6, 11, 3) + '</div><div class="racehd" style="margin-top:14px">First teams out</div><div class="byes">' + f.out.map(x => tm(x, x.rank)).join('') + '</div><p class="dim small" style="margin:8px 0 0">Built from the committee’s latest ranking, so it doesn’t count games played since. Each conference’s top-ranked remaining contender is shown as its champion.' + (f.noG6 ? ' No Group of Six team is in the committee’s top 25 yet, so that spot isn’t named.' : '') + '</p>';
}
function cfpDatesHtml() {
  const now = Date.now(), nx = CFP_DATES.findIndex(x => new Date(x[0]) > now);
  return '<div class="cfpdates">' + CFP_DATES.map(([iso, l, w], i) => '<div class="' + (new Date(iso) < now ? 'past' : i === nx ? 'nx' : '') + '"><span class="small">' + esc(w) + '</span><b>' + esc(l) + '</b></div>').join('') + '</div>';
}
/** The one-line state of IU's season, used by the tab header and the home card. */
function cfpStatus(d) {
  const u = d.cfp?.us, g = d.gs?.live, l = d.gs?.last, opp = d.b10?.teams.find(x => x.id !== d.id && +x.id > 0);
  const now = d.post.length ? '' : g ? 'Live: ' + (g.ourScore ?? 0) + '–' + (g.oppScore ?? 0) + ' ' + (g.home ? 'vs' : 'at') + ' ' + g.opp.short + ' · ' + g.detail : justFinished(l, 48) ? l.result + ' ' + l.ourScore + '–' + l.oppScore + ' ' + (l.home ? 'vs' : 'at') + ' ' + l.opp.short : '';
  const nextPost = d.post.find(x => x.state !== 'post');
  const head = d.post.length ? (nextPost ? (nextPost.note || nextPost.label || 'Postseason') : 'Season complete') : d.inTitle ? 'In the Big Ten title game' : u ? (u.rank > 12 ? 'Outside the top 12' : 'Inside the top 12') : 'Not ranked by the committee';
  const n = d.steps.filter(s => s.cls === 'ok').length;
  const sub = d.post.length ? (nextPost ? 'vs ' + nextPost.opp.name + ' · ' + whenTxt(nextPost.date, nextPost.tbd) : '') : d.inTitle ? 'Win' + (opp ? ' over ' + opp.short : '') + ' and IU is in the playoff' : d.steps.length && !d.dead ? 'Big Ten title-game path: ' + n + ' of ' + d.steps.length + ' results in' : d.dead ? 'Needs an at-large bid' : '';
  return { rank: u?.rank || null, prev: u?.prev || null, head, sub, now };
}
async function raceHtml(t) {
  if (t.key !== 'iufb' || !cfpSeason()) return '';
  const d = await raceData(t); if (collegeSeasonOver(t, d.gs)) return '';
  const h = oddsTilesHtml(d.odds) + b10Box(d) + bubbleBox(d);
  return h ? '<div class="row between"><h3 style="margin:0">College Football Playoff</h3><a class="btn small" href="#/team/iufb/cfp">Bracket, rankings &amp; dates ›</a></div>' + h : '';
}
/** CFP tab on the IU football page. */
async function tabCfp(t, { mount, alive }) {
  mount.innerHTML = '<div class="pic-banner tone-bubble" id="cfpHead">' + spinner() + '</div><div class="split cfpsplit" style="margin-top:18px"><div class="stack"><div class="card racecard" id="cfpPath">' + spinner('Loading the playoff race…') + '</div><div class="card" id="cfpBr" hidden></div></div><div class="stack"><div class="card" id="cfpNews">' + spinner() + '</div><div class="card"><h3>Key dates</h3>' + cfpDatesHtml() + '</div><div class="card"><h3>How teams get in</h3><ul class="needs"><li><b>Five automatic bids:</b> the ACC, Big 12, Big Ten and SEC champions, plus the top-ranked Group of Six team.</li><li><b>Seven at-large bids:</b> the highest-ranked teams left. Notre Dame is guaranteed a spot if it finishes in the top 12.</li><li><b>Seeding:</b> straight from the rankings. The top four get byes, and seeds 5–8 host first-round games.</li></ul></div><div class="card" id="cfpRk"></div></div></div>';
  const draw = async () => {
    const d = await safe(raceData(t), null); if (!alive() || !$('#cfpHead')) return;
    if (!d) { $('#cfpPath').innerHTML = errBox('Playoff data is unavailable right now.'); return; }
    const s = cfpStatus(d), tone = d.inTitle || (s.rank && s.rank <= 12) ? 'in' : 'bubble';
    $('#cfpHead').className = 'pic-banner tone-' + tone;
    $('#cfpHead').innerHTML = '<div class="pb-main"><div class="pb-lab">IU Football · College Football Playoff</div><div class="pb-big">' + esc(s.head) + '</div><div class="pb-sub">' + esc([s.sub, s.now].filter(Boolean).join(' · ')) + '</div></div><div class="pb-tiles"><div><b>' + (s.rank ? '#' + s.rank : 'NR') + '</b><span>Committee' + (s.prev && s.prev !== s.rank ? ', was #' + s.prev : '') + '</span></div><div><b>' + (d.us ? d.us.w + '-' + d.us.l : '—') + '</b><span>Record</span></div>' + (d.odds ? '<div><b>' + esc(d.odds.tiles[0][1]) + '</b><span>' + esc(d.odds.tiles[0][0]) + '</span></div>' : '') + '</div>';
    $('#cfpPath').innerHTML = '<h3>' + (d.post.length ? 'Playoff games' : 'What it takes') + '</h3>' + (d.post.length ? d.post.map(g => gameBox(t, g, g.state === 'post' ? 'FINAL' : g.state === 'in' ? 'LIVE' : 'NEXT')).join('') : '') + oddsTilesHtml(d.odds) + b10Box(d) + bubbleBox(d);
    const br = d.post.length ? '' : bracketHtml(d); $('#cfpBr').hidden = !br; if (br) $('#cfpBr').innerHTML = '<h3>If the rankings held</h3>' + br;
    $('#cfpRk').innerHTML = d.cfp ? '<h3>Committee top 25</h3>' + d.cfp.ranks.map(r => cfpRow(d, r, true)).join('') : '<h3>Committee top 25</h3><div class="muted small">No committee rankings right now.</div>';
  };
  draw(); App.every(() => alive() && draw(), 45000);
  const list = await safe(API.news(t, 40), []); if (!alive() || !$('#cfpNews')) return;
  const race = list.filter(a => a.keep && a.theme && !/^(recap|preview)$/i.test(a.type)).slice(0, 6);
  overviewNews(t, $('#cfpNews'), race.length ? race : list, 'CFP and Big Ten news');
}
/** Home page card. */
async function homeCfp(el, alive) {
  const t = TEAMS.iufb; if (!el || !cfpSeason()) return;
  const d = await safe(raceData(t), null); if (!alive() || !d || (!d.cfp && !d.post.length) || collegeSeasonOver(t, d.gs)) { if (el) el.innerHTML = ''; return; }
  const s = cfpStatus(d), list = await safe(API.news(t, 40), []); if (!alive()) return;
  const top = list.filter(a => a.keep && a.theme).slice(0, 2);
  el.innerHTML = '<div class="card racecard homecfp"><div class="row between"><h3 style="margin:0"><img src="' + teamLogo(t) + '" alt="" width="26" height="26" style="vertical-align:-6px;margin-right:8px">Indiana and the CFP</h3><a class="btn small" href="#/team/iufb/cfp">Full CFP picture ›</a></div><div class="cfpline"><b class="cr">' + (s.rank ? '#' + s.rank : 'NR') + '</b><div><b>' + esc(s.head) + '</b><div class="small muted">' + esc([s.sub, s.now].filter(Boolean).join(' · ')) + '</div></div></div>' + oddsTilesHtml(d.odds) + (d.steps.length && !d.post.length ? '<div class="racesteps" style="margin-top:10px">' + d.steps.map(x => '<div class="rs ' + x.cls + '" data-game="espn|college-football|' + x.gid + '"><span class="ic">' + x.ic + '</span><b>' + esc(x.label) + '</b><span class="small">' + esc(x.note) + '</span></div>').join('') + '</div>' : '') + top.map(a => '<a class="offrow" href="' + esc(a.link) + '" target="_blank" rel="noopener"><span class="t">' + esc(a.title) + '</span><span class="dim small">' + ago(a.date) + '</span></a>').join('') + '</div>';
}
