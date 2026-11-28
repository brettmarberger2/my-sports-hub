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
/** IU football: odds, the path to the Big Ten title game (checked off live) and the teams around the CFP cut line. */
async function raceHtml(t, { odds = true } = {}) {
  const m = new Date().getMonth() + 1;
  if (t.key !== 'iufb' || !(m >= 10 || m === 1)) return '';
  const [o, std, ranks, board, gs] = await Promise.all([odds ? seasonOdds(t) : null, safe(collegeStandings(t), null), safe(collegeRanks(t), []), cfbBoard(), safe(API.gameStatus(t), null)]);
  const post = (gs?.games || []).some(g => g.stype === 3), us = std?.us, cfp = ranks.find(r => r.short === 'CFP');
  let html = oddsTilesHtml(o);
  const path = (CLINCH[t.key] || []).find(c => Date.now() < new Date(c.until));
  if (!post && us) {
    const b10 = [];
    if (path) {
      const st = path.steps.map(([gid, win, label]) => {
        const g = board.find(x => x.id === gid), w = g?.teams.find(x => x.id === win), x = g?.teams.find(y => y.id !== win);
        if (!g) return { label, ic: '○', cls: '', note: '' };
        if (g.state === 'post') return { label, ic: w.win ? '✓' : '✗', cls: w.win ? 'ok' : 'no', note: 'Final ' + w.score + '–' + x.score };
        if (g.state === 'in') return { label, ic: '●', cls: 'live', note: (w.score > x.score ? 'Leading ' : w.score < x.score ? 'Trailing ' : 'Tied ') + w.score + '–' + x.score + ' · ' + g.detail };
        return { label, ic: '○', cls: '', note: whenTxt(g.date) };
      });
      const dead = st.some(s => s.cls === 'no'), done = st.every(s => s.cls === 'ok'), n = st.filter(s => s.cls === 'ok').length;
      b10.push('<div class="racehd">' + esc(path.title) + ' <span class="badge ' + (done ? 'good' : dead ? 'bad' : '') + '">' + (done ? 'Clinched' : dead ? 'Path closed' : n + ' of ' + st.length + ' done') + '</span></div>');
      b10.push('<div class="racesteps">' + st.map((s, i) => '<div class="rs ' + s.cls + '" data-game="espn|college-football|' + path.steps[i][0] + '"><span class="ic">' + s.ic + '</span><b>' + esc(s.label) + '</b><span class="small">' + esc(s.note) + '</span></div>').join('') + '</div>');
      b10.push('<div class="dim small">' + esc(path.note) + ' <a href="' + esc(path.src) + '" target="_blank" rel="noopener">Every team’s scenarios ↗</a></div>');
    } else b10.push('<div class="racehd">Big Ten title race</div>');
    b10.push('<p class="small" style="margin:8px 0 0">IU is <b>' + esc(us.conf) + '</b> in the Big Ten, ' + ord(us.divRank) + ' right now. The top two in the standings play for the title.</p>');
    html += '<div class="racebox">' + b10.join('') + '</div>';
  }
  if (!post && cfp) {
    const u = cfp.us, hi = u ? Math.min(8, Math.max(1, u.rank - 5)) : 8, lo = Math.max(16, (u?.rank || 0) + 2);
    const rows = cfp.ranks.filter(r => r.rank >= hi && r.rank <= lo).map(r => {
      const l = cfbLine(board.find(g => g.teams.some(x => x.id === r.id)), r.id);
      return '<div class="cfprow' + (r.id === String(t.espnId) ? ' us' : '') + (r.rank === 12 ? ' cut' : '') + '"><span class="n">' + r.rank + '</span><img src="' + esc(r.logo) + '" alt="" onerror="this.style.visibility=\'hidden\'"><b>' + esc(r.name) + '</b><span class="small dim">' + esc(r.rec) + '</span><span class="small g ' + l.cls + '">' + (l.html ? l.txt : esc(l.txt)) + '</span></div>';
    }).join('');
    const moved = u?.prev && u.prev !== u.rank ? (u.prev < u.rank ? ', down from #' : ', up from #') + u.prev : '';
    html += '<div class="racebox"><div class="racehd">Getting into the playoff</div><p class="small" style="margin:0 0 8px">' + (u ? 'IU is <b>#' + u.rank + '</b> in the committee rankings' + moved + '. ' : 'IU is not in the committee rankings. ') + 'The field is 12 teams: the ACC, Big 12, Big Ten and SEC champions, the best Group of Six champion, and at-large picks. ' + (u && u.rank > 12 ? 'Without the Big Ten title, IU needs an at-large bid, so losses by the teams above help.' : '') + '</p>' + rows + '<div class="dim small" style="margin-top:6px">The line marks #12. Champions ranked below it can take spots, so the real cut can be higher.</div></div>';
  }
  return html ? '<h3>What it takes</h3>' + html : '';
}
