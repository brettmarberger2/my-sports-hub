/* Indiana University teams: Big Ten standings, AP / Coaches rankings, team record and the college team page.
   Also the Phillies' offseason state. Data: ESPN public API. */

const ESPN_V2 = t => `https://site.api.espn.com/apis/v2/sports/${t.sport}/${t.league}`;
const ESPN_SITE = t => `https://site.api.espn.com/apis/site/v2/sports/${t.sport}/${t.league}`;

/** One conference's standings, normalised, with our team flagged and conference rank assigned. */
async function collegeStandings(t) {
  const j = await getJSON(`${ESPN_V2(t)}/standings?level=3`, 180);
  const grp = (j.children || []).find(c => (c.standings?.entries || []).some(e => String(e.team.id) === String(t.espnId))) || (j.children || []).find(c => c.name === t.confGroup);
  const st = (e, n) => e.stats.find(s => s.name === n);
  const rows = (grp?.standings?.entries || []).map(e => {
    const ov = String(st(e, 'overall')?.displayValue || '0-0'), [w = 0, l = 0, tt = 0] = ov.split('-').map(x => +x || 0);
    const cf = e.stats.find(s => /^vs\.?\s*conf/i.test(s.name))?.displayValue || '';
    const [cw = 0, cl = 0] = cf.split('-').map(x => +x || 0);
    return { id: String(e.team.id), name: e.team.displayName, abbr: e.team.abbreviation, logo: e.team.logos?.[0]?.href || '', w, l, t: tt, pct: pct(w, l, tt), cw, cl, conf: cf || '0-0', confPct: pct(cw, cl), streak: st(e, 'streak')?.displayValue || '', diff: st(e, 'pointDifferential')?.displayValue || '', us: String(e.team.id) === String(t.espnId) };
  }).sort((a, b) => b.confPct - a.confPct || (b.cw + b.cl) - (a.cw + a.cl) || b.pct - a.pct || a.name.localeCompare(b.name));
  rows.forEach((r, i) => (r.divRank = i + 1));
  return { name: grp?.name || t.confGroup, short: t.conf, rows, us: rows.find(r => r.us) || null, started: rows.some(r => r.w + r.l > 0) };
}

/** AP / Coaches (and CFP, once it exists) polls with our team's position. */
async function collegeRanks(t) {
  const j = await getJSON(`${ESPN_SITE(t)}/rankings`, 600);
  return (j.rankings || []).map(r => {
    const short = /playoff/i.test(r.name) ? 'CFP' : /AP/i.test(r.name) ? 'AP' : /coach/i.test(r.name) ? 'Coaches' : r.name;
    const ranks = (r.ranks || []).map(x => ({ rank: x.current, prev: x.previous, id: String(x.team?.id), name: x.team?.location || x.team?.name, abbr: x.team?.abbreviation, logo: x.team?.logos?.[0]?.href || '', rec: x.recordSummary || '', pts: x.points, trend: x.trend }));
    return { name: r.name, short, ranks, us: ranks.find(x => x.id === String(t.espnId)) || null };
  });
}
const apRank = ranks => (ranks || []).find(r => r.short === 'AP')?.us?.rank ?? null;

/** Team info in the same shape API.team returns for the pro teams. */
async function collegeInfo(t) {
  const [std, ranks] = await Promise.all([collegeStandings(t), safe(collegeRanks(t), [])]);
  const us = std.us, ap = apRank(ranks), cfp = ranks.find(r => r.short === 'CFP')?.us?.rank ?? null;
  const parts = [cfp ? `CFP #${cfp}` : ap ? `AP #${ap}` : '', std.started && us ? `${ord(us.divRank)} in ${t.conf}` : `${t.conf} · ${t.sport === 'football' ? 'fall' : 'winter'} season`].filter(Boolean);
  return { id: String(t.espnId), name: t.name, color: t.primary, logo: teamLogo(t), summary: us ? `${us.w}-${us.l}` : '0-0', w: us?.w || 0, l: us?.l || 0, tie: us?.t || 0, otl: 0, standingSummary: parts.join(' · '), venue: null, links: [], nextEvent: null, confRecord: us?.conf || '', ap, cfp };
}

/** Record + standing from the league standings table, used when ESPN's team endpoint is unavailable. */
async function teamInfoFromTable(t) {
  const tbl = await API.leagueTable(t.league), us = tbl.teams.find(x => String(x.id) === String(t.mlbId || t.espnId));
  if (!us) throw new Error('team not in standings');
  const standing = t.league === 'nba' ? `${ord(us.seed)} in the ${us.conf}` : `${ord(us.divRank)} in ${shortDiv(us.divName)}`;
  return { id: String(us.id), name: t.name, color: t.primary, logo: teamLogo(t), summary: `${us.w}-${us.l}${us.t ? '-' + us.t : ''}`, w: us.w, l: us.l, tie: us.t || 0, otl: 0, standingSummary: standing, venue: null, links: [], nextEvent: null };
}

/** "Playoff picture" stand-in for college teams: ranking + conference position, shaped like the pro pictures the home page reads. */
/** A college season is over once nothing is live or scheduled and the last game is played (bowl or playoff included). */
function collegeSeasonOver(t, gs) {
  if (!gs || gs.live || gs.next || !gs.last) return false;
  const d = new Date(), m = d.getMonth() + 1;
  if (t.sport === 'football' && m === 12 && d.getDate() <= 10 && !gs.games.some(g => g.stype === 3)) return false;   // bowl and playoff games are still being announced
  return true;
}
const offFlag = (k, v) => { try { if (v === undefined) return localStorage.getItem('off:' + k) === '1'; localStorage.setItem('off:' + k, v ? '1' : '0'); } catch (e) { return false; } };
/** "IU went 11-3: Big Ten champions, then lost to BYU 31–21 in the CFP first round." */
function collegeRecap(t, gs) {
  const g = (gs?.games || []).filter(x => x.state === 'post' && x.stype !== 1 && x.result), w = g.filter(x => x.result === 'W').length, l = g.filter(x => x.result === 'L').length;
  const title = g.find(x => /championship/i.test(x.note || x.label || '') && x.stype !== 3), post = g.filter(x => x.stype === 3), last = post[post.length - 1];
  const bits = [];
  if (title) bits.push(title.result === 'W' ? `<b>${esc(t.conf)} champions</b> (beat ${esc(title.opp.short)} ${title.ourScore}–${title.oppScore})` : `lost the ${esc(t.conf)} title game to ${esc(title.opp.short)}`);
  if (last) bits.push(`${last.result === 'W' ? 'won' : 'lost'} ${last.result === 'W' ? 'vs' : 'to'} ${esc(last.opp.short)} ${Math.max(last.ourScore, last.oppScore)}–${Math.min(last.ourScore, last.oppScore)} in the ${esc((last.note || last.label || 'postseason').replace(/ Game$/, '').replace(/College Football Playoff/, 'CFP'))}`);
  return { w, l, title, last, text: `${t.college ? 'Indiana' : 'The ' + esc(t.nick)} went <b>${w}-${l}</b>${bits.length ? ': ' + bits.join(', then ') : ''}.` };
}
/** The recruiting class (ESPN): signees and commits with grade, stars and ESPN 300 rank. */
const recruitYear = (d = new Date()) => (d.getMonth() >= 6 ? d.getFullYear() + 1 : d.getFullYear());
async function recruitClass(t, year = recruitYear()) {
  const j = await getJSON(`${ESPN.core(t)}/seasons/${year}/teams/${t.espnId}/recruits?limit=100`, 3600);
  const rows = await pool(j.items || [], 8, it => safe(getJSON(it.$ref.replace(/^http:/, 'https:'), 21600), null));
  const at = (r, n) => r.attributes?.find(a => a.name === n)?.value;
  return { year, list: rows.filter(Boolean).map(r => { const a = r.athlete || {}, g = +r.grade || 0, rk = at(r, 'rank');
    return { id: a.id, name: a.displayName, pos: a.position?.abbreviation || '', ht: a.height ? `${Math.floor(a.height / 12)}'${a.height % 12}"` : '', wt: a.weight || '', from: [a.hometown?.city, a.hometown?.stateAbbreviation].filter(Boolean).join(', '), hs: a.highSchool?.name || '', grade: g,
      stars: g >= 90 ? 5 : g >= 80 ? 4 : g >= 70 ? 3 : g >= 60 ? 2 : 0, rank: rk && rk < 999 ? rk : null, posRank: at(r, 'positionRank'), status: r.status?.description || '', link: a.links?.find(l => (l.rel || []).includes('playercard'))?.href || '' };
  }).sort((a, b) => b.grade - a.grade || a.name.localeCompare(b.name)) };
}
function recruitHtml(t, rc, { limit = 100 } = {}) {
  if (!rc?.list?.length) return '<div class="muted small">ESPN has no recruiting class listed yet.</div>';
  const L = rc.list, signed = L.filter(r => /sign|enroll/i.test(r.status)).length, top = L.filter(r => r.stars >= 4).length, e300 = L.filter(r => r.rank).length, inState = L.filter(r => / IN$/.test(r.from)).length;
  const star = n => (n ? '★'.repeat(n) : '—');
  return `<div class="oddsrow"><div><b>${L.length}</b><span>${signed === L.length ? 'Signed' : signed + ' signed · ' + (L.length - signed) + ' committed'}</span></div><div><b>${top}</b><span>Four-star or better</span></div><div><b>${e300}</b><span>In the ESPN 300</span></div><div><b>${inState}</b><span>From Indiana</span></div></div>
    <div class="reclist">${L.slice(0, limit).map(r => `<a class="recrow" href="${esc(r.link || '#')}" target="_blank" rel="noopener"><span class="rn"><span class="rs">${star(r.stars)}</span><b>${esc(r.name)}</b><span class="small muted">${esc([r.pos, [r.ht, r.wt ? r.wt + ' lb' : ''].filter(Boolean).join(', '), r.from].filter(Boolean).join(' · '))}</span><span class="small dim">${esc(r.hs)}</span></span><span class="rg"><b>${r.grade || '—'}</b><span class="small dim">${r.rank ? 'ESPN 300 #' + r.rank : r.posRank && r.posRank < 999 ? '#' + r.posRank + ' ' + esc(r.pos) : 'grade'}</span></span></a>`).join('')}</div>
    ${L.length > limit ? `<a class="btn small" style="margin-top:10px" href="#/team/${t.key}/recruits">All ${L.length} recruits ›</a>` : ''}
    <p class="dim small" style="margin:8px 0 0">ESPN recruiting grades. On ESPN's scale 90+ is five stars, 80–89 four, 70–79 three. Tap a player for his ESPN profile.</p>`;
}
async function tabRecruits(t, { mount, alive }) {
  mount.innerHTML = `<div class="card">${spinner('Loading the recruiting class…')}</div>`;
  const [rc, news] = await Promise.all([safe(recruitClass(t), null), safe(API.news(t, 40), [])]); if (!alive()) return;
  const rnews = news.filter(a => a.keep && /recruit|commit|sign|class|portal|transfer|five-star|four-star/i.test(a.title));
  mount.innerHTML = `<div class="split"><div class="stack"><div class="card"><h3>${rc?.year || recruitYear()} recruiting class</h3>${recruitHtml(t, rc)}</div></div><div class="stack"><div class="card" id="recNews"></div></div></div>`;
  overviewNews(t, $('#recNews'), rnews.length ? rnews : news, rnews.length ? 'Recruiting and portal news' : 'Latest ' + t.nick + ' news');
}

async function collegePicture(t) {
  const [std, ranks, gs] = await Promise.all([collegeStandings(t), safe(collegeRanks(t), []), safe(API.gameStatus(t), null)]);
  const us = std.us || { id: String(t.espnId), w: 0, l: 0, t: 0, conf: '0-0', divRank: 0, divName: t.conf };
  const ap = apRank(ranks), cfp = ranks.find(r => r.short === 'CFP')?.us?.rank ?? null, coach = ranks.find(r => r.short === 'Coaches')?.us?.rank ?? null;
  const lead = cfp ? `#${cfp} IN THE CFP RANKINGS` : ap ? `#${ap} IN THE AP POLL` : coach ? `#${coach} IN THE COACHES POLL` : 'UNRANKED';
  const rec = `${us.w}-${us.l}${us.t ? '-' + us.t : ''}`;
  const sub = std.started ? `${rec} overall · ${us.conf} ${t.conf} · ${ord(us.divRank)} in the conference` : `Season ${t.sport === 'football' ? 'underway' : 'starting'} · ${t.conf} play hasn't begun`;
  return {
    kind: t.league, college: true, us: { ...us, divName: t.conf }, tone: ap || cfp ? 'in' : 'idle', headline: lead, sub, bullets: [], tiles: [], left: 0, G: t.gamesInSeason, inField: !!(ap || cfp),
    statusShort: `${ap || cfp ? `${cfp ? 'CFP' : 'AP'} #${cfp || ap} · ` : ''}${rec}`, scopes: [{ key: 'conf', label: t.conf, rows: std.rows }], ranks, std,
    ...collegeOffFields(t, gs),
  };
}
function collegeOffFields(t, gs) {
  const over = collegeSeasonOver(t, gs); offFlag(t.key, over);
  if (!over) return {};
  const r = collegeRecap(t, gs);
  return { offseason: true, tone: r.title?.result === 'W' ? 'in' : 'idle', headline: 'SEASON OVER', sub: r.text.replace(/<[^>]+>/g, ''), statusShort: `Offseason · ${r.w}-${r.l}${r.title?.result === 'W' ? ' · ' + t.conf + ' champs' : ''}`, offLead: r.text,
    offNext: t.sport === 'football' ? 'Next: the transfer portal, early enrollees and spring practice' : 'Next: the transfer portal and recruiting', offLabel: t.sport === 'football' ? 'RECRUITING & OFFSEASON' : 'OFFSEASON' };
}

/* Wrap the shared data functions so the college teams and the Phillies' offseason flow through every existing page. */
{
  const baseTeam = API.team.bind(API), basePicture = API.picture;
  API.team = async t => {
    if (t.college) return collegeInfo(t);
    try { return await baseTeam(t); } catch (e) { return teamInfoFromTable(t); }
  };
  API.picture = async t => {
    if (t.college) return collegePicture(t);
    const pic = await basePicture(t);
    if (t.league === 'mlb') await applyMlbOffseason(pic, t);
    return pic;
  };
}

/** Once the Phillies' last game is played, re-label the MLB picture as an offseason summary. */
async function applyMlbOffseason(pic, t) {
  if (!pic || pic.left > 0 || !pic.us) return;
  const ps = await safe(API.mlbPostseason(), null);
  const mine = (ps?.series || []).filter(s => s.involvesUs);
  if (mine.some(s => !s.over)) return;
  const last = mine[mine.length - 1], us = pic.us, rec = `${us.w}-${us.l}`;
  pic.offseason = true; pic.tone = 'idle'; pic.bullets = []; pic.offNext = 'Spring training opens in February'; pic.offLabel = 'OFFSEASON MOVES';
  if (last) {
    const usIsA = last.teamA.id === t.mlbId, uw = usIsA ? last.winsA : last.winsB, ow = usIsA ? last.winsB : last.winsA, opp = usIsA ? last.teamB : last.teamA, won = uw > ow;
    pic.postseasonResult = { series: last, won, uw, ow, opp };
    if (won && last.gameType === 'W') { pic.headline = 'WORLD SERIES CHAMPIONS'; pic.sub = `${rec} in the regular season · beat ${opp.name} ${uw}-${ow}`; pic.statusShort = 'World Series champions'; pic.tone = 'in'; }
    else { pic.headline = 'SEASON OVER'; pic.sub = `${rec} in the regular season · lost the ${last.round} to ${opp.name} (${uw}-${ow})`; pic.statusShort = `Offseason · out in the ${last.round.replace(' Series', '')}`; }
  } else {
    pic.headline = 'SEASON OVER'; pic.sub = `${rec} in the regular season · missed the postseason`; pic.statusShort = `Offseason · ${rec}`;
  }
}

/** Offseason card for a Philly team that is done for the year. */
function offseasonBannerHtml(pic, t) {
  const r = pic.postseasonResult;
  return `<div class="pic-banner tone-${pic.tone === 'in' ? 'in' : 'idle'}" style="margin-bottom:18px">
    <div class="pb-main"><div class="pb-lab">${esc(t.nick)} · Offseason</div><div class="pb-big">${esc(pic.headline)}</div><div class="pb-sub">${esc(pic.sub)}</div></div>
    <div class="pb-tiles"><div><b>${pic.us.w}-${pic.us.l}</b><span>Final record</span></div>${r ? `<div><b>${r.uw}-${r.ow}</b><span>${esc(r.series.round.replace(' Series', ''))}</span></div>` : ''}</div></div>`;
}

/* ---------- College team page ---------- */
const COLLEGE_TABS = [['overview', 'Overview'], ['cfp', 'CFP'], ['recruits', 'Recruiting'], ['season', 'Season'], ['news', 'News'], ['schedule', 'Schedule'], ['picture', 'Standings & Rankings'], ['roster', 'Roster'], ['injuries', 'Injuries'], ['stats', 'Stats'], ['shop', 'Shop']];

function collegeStandingsTable(std, t, { windowAround = false } = {}) {
  if (!std.rows.length) return errBox('Conference standings are not available yet.');
  let rows = std.rows;
  if (windowAround && std.us) { const i = rows.indexOf(std.us), a = Math.max(0, Math.min(i - 3, rows.length - 7)); rows = rows.slice(a, a + 7); }
  const cols = [
    { key: 'divRank', label: '#', num: true },
    { key: 'name', label: std.short || t.conf, fmt: r => `<div class="pname"><img src="${esc(r.logo)}" style="border-radius:0;background:none;border:0;width:24px;height:24px;object-fit:contain" alt="" onerror="this.style.visibility='hidden'">${r.us ? `<b>${esc(r.name)}</b>` : esc(r.name)}</div>`, sortVal: r => r.name },
    { key: 'conf', label: 'Conf', num: true, sortVal: r => r.confPct, fmt: r => `<b>${esc(r.conf)}</b>` },
    { key: 'w', label: 'Overall', num: true, sortVal: r => r.pct, fmt: r => `${r.w}-${r.l}${r.t ? '-' + r.t : ''}` },
    { key: 'streak', label: 'Strk', num: true },
    { key: 'diff', label: 'Diff', num: true, sortVal: r => parseFloat(r.diff) || 0 },
  ];
  return renderTable(`cstd-${t.key}${windowAround ? '-w' : ''}`, cols, rows, { rowClass: r => (r.us ? 'us hl' : '') }) + (std.started ? '' : `<p class="small dim" style="margin:8px 2px 0">Conference play hasn't started yet, so every team is 0-0 and listed alphabetically.</p>`);
}
function pollCardHtml(poll, t, { limit = 25 } = {}) {
  const shown = poll.ranks.slice(0, limit), usIn = shown.some(x => x.id === String(t.espnId));
  const line = x => `<tr class="${x.id === String(t.espnId) ? 'us hl' : ''}"><td class="num"><b>${x.rank}</b></td><td><div class="pname"><img src="${esc(x.logo)}" style="border-radius:0;background:none;border:0;width:22px;height:22px;object-fit:contain" alt="" onerror="this.style.visibility='hidden'">${x.id === String(t.espnId) ? `<b>${esc(x.name)}</b>` : esc(x.name)}</div></td><td class="num nw">${esc(x.rec)}</td><td class="num dim">${x.prev && x.prev !== x.rank ? (x.prev > x.rank ? `<span class="win">▲${x.prev - x.rank}</span>` : `<span class="loss">▼${x.rank - x.prev}</span>`) : '—'}</td></tr>`;
  const extra = !usIn && poll.us ? line(poll.us) : '';
  return `<div class="table-wrap"><table class="data"><thead><tr><th class="num">#</th><th class="stk">Team</th><th class="num">Record</th><th class="num">Move</th></tr></thead><tbody>${shown.map(line).join('')}${extra ? `<tr class="secrow"><td colspan="4" class="dim small" style="text-align:center">…</td></tr>${extra}` : ''}</tbody></table></div>`;
}

async function tabCollegeOverview(t, { mount, alive }) {
  mount.innerHTML = `<div class="card offcard" id="ovOff" hidden></div>${t.key === 'iufb' ? '<div class="card racecard" id="ovRace" hidden></div>' : ''}<div class="card brief" id="ovBrief">${spinner('Catching you up…')}</div><div class="split"><div class="stack">
      <div class="card" id="ovGames">${spinner()}</div>
      <div class="card" id="ovLast">${spinner('Loading last game…')}</div>
      <div class="card"><h3>${esc(t.conf)} standings</h3><div id="ovStd">${spinner()}</div></div>
    </div><div class="stack">
      <div class="card" id="ovRank">${spinner('Loading rankings…')}</div>
      <div class="card" id="ovOutlook">${spinner()}</div>
      <div class="card" id="ovCoach"></div>
    </div></div>`;
  const gsP = safe(API.gameStatus(t)), stdP = safe(collegeStandings(t), null), rankP = safe(collegeRanks(t), []), rosterP = safe(API.roster(t)), newsP = safe(API.news(t, 14), []), infoP = safe(API.team(t));
  const drawGames = async () => {
    const gs = await gsP; if (!alive() || !gs) { if (alive()) $('#ovGames').innerHTML = errBox('Schedule data unavailable.'); return; }
    const played = gs.games.filter(g => g.state === 'post' && g.stype !== 1), upcoming = gs.games.filter(g => g.state === 'pre' && g.stype !== 1).slice(0, 5);
    $('#ovGames').innerHTML = `<h3>Game center</h3><div class="grid g2">${gs.live ? gameBox(t, gs.live, 'LIVE') : gameBox(t, gs.next, 'NEXT')}${gameBox(t, gs.last, 'LAST')}</div>
      ${played.length ? `<div class="row" style="margin-top:14px"><span class="small muted">Recent form</span>${resultDots(played.slice(-8))}</div>` : ''}
      ${upcoming.length ? `<h4 style="margin-top:16px">Coming up</h4><div class="stack" style="gap:6px">${upcoming.map(g => `<div class="row between small click" data-game="${gameRef(t, g)}" style="cursor:pointer"><span class="row" style="gap:8px"><img src="${esc(g.opp.logo)}" width="22" height="22" alt="" onerror="this.style.visibility='hidden'"> ${g.home ? 'vs' : '@'} ${esc(g.opp.name)} <span data-odds="${gameRef(t, g)}"></span></span><span class="muted">${esc(fmtDay(g.date))} · ${g.tbd ? 'time TBD' : esc(fmtTime(g.date))}${g.tv ? ' · ' + esc(g.tv) : ''}</span></div>`).join('')}</div>` : ''}
      ${resultsListHtml(t, played)}
      <a class="btn small" style="margin-top:14px" href="#/team/${t.key}/schedule">Full schedule &amp; results →</a>`;
    fillPreviewLines($('#ovGames'));
  };
  gsP.then(async gs => {
    if (!alive() || !collegeSeasonOver(t, gs)) return;
    const r = collegeRecap(t, gs), rc = t.sport === 'football' ? await safe(recruitClass(t), null) : null, el = $('#ovOff'); if (!alive() || !el) return;
    el.hidden = false;
    el.innerHTML = `<div class="row between"><h3 style="margin:0">The offseason</h3>${rc ? `<a class="btn small" href="#/team/${t.key}/recruits">Full recruiting class ›</a>` : ''}</div><p class="small muted" style="margin:10px 0 4px">${r.w}-${r.l}${r.title?.result === 'W' ? ' · ' + esc(t.conf) + ' champions' : ''}${r.last ? ' · final game: ' + esc(r.last.result) + ' ' + r.last.ourScore + '–' + r.last.oppScore + ' vs ' + esc(r.last.opp.short) : ''}</p>${r.last ? `<div class="row" style="gap:8px;margin-bottom:6px"><a class="btn small" href="javascript:void(0)" data-game="${gameRef(t, r.last)}">Final game box score ›</a>${ytLink(r.last.home ? r.last.opp.name : t.name, r.last.home ? t.name : r.last.opp.name, r.last.date, 'Highlights')}</div>` : ''}${rc ? `<h4 style="margin-top:14px">${rc.year} recruiting class</h4>${recruitHtml(t, rc, { limit: 6 })}` : ''}`;
  });
  const drawRace = async () => { const h = await safe(raceHtml(t), ''), e = $('#ovRace'); if (alive() && e) { e.hidden = !h; if (h) e.innerHTML = h; } };
  if (t.key === 'iufb') { drawRace(); App.every(() => alive() && drawRace(), 45000); }
  drawGames(); App.every(() => alive() && drawGames(), 45000);
  gsP.then(gs => lastGameCard(t, gs, alive));
  stdP.then(s => { if (alive()) $('#ovStd').innerHTML = s ? collegeStandingsTable(s, t, { windowAround: true }) + `<a class="btn small" style="margin-top:12px" href="#/team/${t.key}/picture">Full ${esc(t.conf)} standings →</a>` : errBox('Standings unavailable.'); });
  renderBrief(t, $('#ovBrief'), alive).catch(e => { console.error(e); if (alive()) $('#ovBrief').innerHTML = errBox('The season briefing could not be built right now.'); });
  rankP.then(ranks => {
    if (!alive()) return;
    const main = ranks.find(r => r.short === 'CFP') || ranks.find(r => r.short === 'AP') || ranks[0];
    $('#ovRank').innerHTML = main ? `<h3>${esc(main.name)}</h3>${pollCardHtml(main, t, { limit: 10 })}<a class="btn small" style="margin-top:12px" href="#/team/${t.key}/picture">All polls →</a>` : `<h3>Rankings</h3><div class="muted small">Polls aren't out yet.</div>`;
  });
  const [info, roster, std, ranks] = await Promise.all([infoP, rosterP, stdP, rankP]); if (!alive()) return;
  const us = std?.us, rows = [];
  rows.push(['Record', info ? `${esc(info.summary)} overall${us && std.started ? ` · ${esc(us.conf)} in ${esc(t.conf)}` : ''}` : '—']);
  ranks.forEach(r => rows.push([r.name, r.us ? `<b>#${r.us.rank}</b>${r.us.prev && r.us.prev !== r.us.rank ? ` (was #${r.us.prev})` : ''}` : 'Not ranked']));
  if (std?.started && us) rows.push(['Conference', `${ord(us.divRank)} of ${std.rows.length} in the ${esc(t.conf)}`]);
  const inj = (roster?.players || []).filter(p => p.injuries.length);
  rows.push(['Health report', inj.length ? `${inj.length} listed: ${inj.slice(0, 4).map(p => `${esc(p.name)} (${esc(p.injuries[0].status)})`).join(', ')}${inj.length > 4 ? '…' : ''}` : 'No players currently listed as injured']);
  $('#ovOutlook').innerHTML = `<h3>Outlook</h3><dl class="kv" style="grid-template-columns:110px 1fr">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  const hc = roster?.coach;
  $('#ovCoach').innerHTML = `<h3>Head coach</h3>${hc ? `<div style="font-size:1.3rem;font-weight:700">${esc(hc.firstName)} ${esc(hc.lastName)}</div><div class="muted small">${hc.experience ? hc.experience + ' seasons as a head coach' : 'Indiana University'}</div>` : '<div class="muted small">Not available.</div>'}<a class="btn small" style="margin-top:10px" href="${esc(t.staffUrl)}" target="_blank" rel="noopener">Coaching staff ↗</a>`;
}

async function tabCollegePicture(t, { mount, alive }) {
  const [pic, ranks] = await Promise.all([API.picture(t), safe(collegeRanks(t), [])]); if (!alive()) return;
  mount.innerHTML = `<div class="pic-banner tone-${pic.tone}"><div class="pb-main"><div class="pb-lab">${esc(t.nick)} · ${esc(t.conf)}</div><div class="pb-big">${esc(pic.headline)}</div><div class="pb-sub">${esc(pic.sub)}</div></div></div>
    <div class="card racecard" id="picRace" style="margin-top:18px" hidden></div><div class="section" style="margin-top:22px"><h2>${esc(t.conf)} standings</h2><p class="section-sub">Ordered by conference record${pic.std.started ? '' : '. Conference play has not started yet, so every team shows 0-0'}.</p>${collegeStandingsTable(pic.std, t)}</div>
    <div class="section"><h2>Polls</h2><div class="grid g2">${ranks.length ? ranks.map(r => `<div class="card"><h3>${esc(r.name)}</h3>${pollCardHtml(r, t)}</div>`).join('') : '<div class="card"><div class="muted small">No polls published yet.</div></div>'}</div></div>`;
  safe(raceHtml(t), '').then(h => { const el = $('#picRace'); if (alive() && el && h) { el.hidden = false; el.innerHTML = h; } });
}
