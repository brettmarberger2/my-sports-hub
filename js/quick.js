/* Game day: one pop-up with everything for the teams that matter right now.
   Next game (time, TV, line, win chance, injuries, projected starters), last result, standings, headlines. */

const QV_SHORT = { eagles: 'Eagles', sixers: '76ers', iufb: 'IU Football', iubb: 'IU Basketball', phillies: 'Phillies' };
const qvWindow = (rows, id, n = 7) => { if (!rows?.length) return []; const i = Math.max(0, rows.findIndex(r => String(r.id) === String(id))), a = Math.max(0, Math.min(i - 3, rows.length - n)); return rows.slice(a, a + n); };

async function qvPane(t) {
  const [info, gs, pic, news, injr] = await Promise.all([timeout(safe(API.team(t), null), 8000), timeout(safe(API.gameStatus(t), null), 8000), timeout(safe(API.picture(t), null), 8000), timeout(safe(API.news(t, 12), []), 8000, []), timeout(safe(API.injuries(t), null), 8000)]);
  const off = !!pic?.offseason, g = off ? null : (gs?.live || gs?.next), last = gs?.last, lg = t.league;
  let sum = null, depth = null;
  if (g && !t.mlbId) {
    const [, , id] = gameRef(t, g).split('|');
    [sum, depth] = await Promise.all([safe(API.gameSummary('espn', lg, id), null), safe(API.depth({ sport: t.sport, league: lg, espnId: t.espnId }), null)]);
  }
  const ourId = String(t.mlbId || t.espnId), fresh = !off && !gs?.live && justFinished(last, 48), race = await timeout(safe(raceHtml(t), ''), 6000, '');
  const us = sum?.teams?.find(x => x.id === ourId), them = sum?.teams?.find(x => x !== us);
  const injAll = injr?.list || ((sum?.injuries || {})[ourId] || []).filter(i => !/^Active$/i.test(i.status)), inj = injAll.slice(0, 5);
  const win = us && sum?.predict?.[us.id];
  const starters = depthStarters(lg, depth).filter(x => x[1]).slice(0, 10);
  const state = pic?.offseason ? 'Offseason' : g ? (gs.live ? 'Live now' : 'Next up') : 'No game scheduled';

  const game = g ? `<a class="qv-game" href="javascript:void(0)" data-game="${gameRef(t, g)}">
      <div class="qv-lab"><span class="${gs.live ? 'badge live' : 'qv-tag'}">${gs.live ? 'Live' : 'Next up'}</span><span>${esc(g.label || LEAGUES[lg]?.short || '')} · ${gs.live ? `<b>${g.ourScore ?? 0}–${g.oppScore ?? 0}</b> ${esc(g.detail)}` : esc(whenTxt(g.date, g.tbd))}</span></div>
      <div class="qv-vs"><img src="${esc(teamLogo(t))}" alt=""><b>${esc(t.abbr)}</b><span>${g.home ? 'vs' : '@'}</span><img src="${esc(g.opp.logo)}" alt="" onerror="this.style.visibility='hidden'"><b>${rkTag(g.oppRank)}${esc(g.opp.abbr || g.opp.short)}</b></div>
      <div class="small muted">${esc([g.opp.name, g.venue, g.tv].filter(Boolean).join(' · '))}${gs.live || g.tbd ? '' : ` · <b>${esc(countdown(g.date))}</b>`}</div></a>
    ${g.tv ? `<div class="small" style="margin:-4px 0 8px 2px">${watchLink(g.tv, gs.live ? 'Live on' : 'On')}</div>` : ''}
    ${sum?.odds || win != null ? `<div class="pvodds qv-odds">${sum.odds ? `<div><span class="muted small">Line${sum.odds.provider ? ` (${esc(sum.odds.provider)})` : ''}</span><b>${esc(sum.odds.details || '—')}</b></div><div><span class="muted small">Over/under</span><b>${esc(sum.odds.ou ?? '—')}</b></div>` : ''}${win != null && them ? `<div class="pvwin"><span class="muted small">ESPN win projection</span><div class="bar"><i style="width:${win}%"></i></div><div class="row between small"><b>${esc(us.abbr)} ${win.toFixed(0)}%</b><b>${esc(them.abbr)} ${(100 - win).toFixed(0)}%</b></div></div>` : ''}</div>` : ''}
    <div class="qv-cols">
      <div><h4 class="qv-h">Injuries${injAll.length ? ` <span class="dim">${injAll.length}</span>` : ''}</h4>${inj.length ? inj.map(i => `<div class="pvrow"><span><b>${esc(i.name)}</b> <span class="dim small">${esc(i.pos)}</span></span><span class="badge ${/out|reserve/i.test(i.status) ? 'bad' : ''}">${esc(i.status)}</span></div>`).join('') + (injAll.length > inj.length ? `<a class="small" href="#/team/${t.key}/injuries">+${injAll.length - inj.length} more · full injury report ›</a>` : `<a class="small" href="#/team/${t.key}/injuries">Full injury report ›</a>`) : '<div class="muted small">None listed.</div>'}</div>
      <div><h4 class="qv-h">Projected starters</h4>${starters.length ? starters.map(([p, n]) => `<div class="pvrow"><span class="muted">${esc(p)}</span><b>${esc(n)}</b></div>`).join('') : '<div class="muted small">Not published yet. Open the full preview for the latest.</div>'}</div></div>
    <a class="btn small primary" style="margin-top:10px" href="javascript:void(0)" data-game="${gameRef(t, g)}">Full preview, lineups &amp; odds ›</a>`
    : off ? `<div class="qv-game flat offbox"><div class="qv-lab"><span class="qv-tag">${esc(pic.offLabel ? (pic.offLabel.charAt(0) + pic.offLabel.slice(1).toLowerCase()) : 'Offseason')}</span><a class="small" href="#/team/${t.key}/news" style="margin-left:auto">All ${esc(t.nick)} news ›</a></div>${offNewsRows(t, news, 5)}<div class="dim small" style="margin-top:8px">${esc(pic.offNext || '')}${last ? ` · final game: <a href="javascript:void(0)" data-game="${gameRef(t, last)}">${esc(last.result)} ${last.ourScore}–${last.oppScore} ${last.home ? 'vs' : '@'} ${esc(last.opp.abbr || last.opp.short)}</a>` : ''}</div></div>`
    : `<div class="qv-game flat"><div class="qv-lab"><span class="qv-tag">${esc(state)}</span></div><div class="muted small">Nothing on the schedule right now.</div></div>`;

  const lastHtml = last && !off ? `<a class="qv-last${fresh ? ' fresh' : ''}" href="javascript:void(0)" data-game="${gameRef(t, last)}">${resultChip(last)} <span>${last.home ? 'vs' : '@'} ${esc(last.opp.name)}</span><span class="dim small">${esc(fmtDate(last.date, { month: 'short', day: 'numeric' }))} · box score ›</span></a>` : '';
  const rows = pic ? (pic.college ? qvWindow(pic.scopes[0].rows, ourId) : pic.kind === 'nfl' ? (pic.scopes[0].rows || []) : pic.kind === 'nba' ? qvWindow(pic.scopes[0].rows, ourId) : (pic.scopes[0]?.rows || [])) : [];
  const stand = rows.length ? `<h4 class="qv-h">${pic.college ? esc(t.conf) : pic.kind === 'nba' ? (pic.us.conf === 'East' ? 'Eastern Conference' : 'Western Conference') : esc(shortDiv(pic.us.divName || ''))}</h4><div class="mini qv-mini">${rows.map((r, i) => `<div class="${String(r.id) === ourId ? 'us' : ''}"><span class="s">${pic.kind === 'nba' ? (r.seed ?? i + 1) : (r.divRank ?? i + 1)}</span><img src="${esc(r.logo)}" alt="" onerror="this.style.visibility='hidden'"><b>${esc(r.abbr)}</b><span class="rec">${r.w}-${r.l}${r.t ? '-' + r.t : ''}</span></div>`).join('')}</div>` : '';
  const topNews = news?.length && !off ? newsSplit(news).top.slice(0, 3) : [];   // offseason teams already lead with their moves
  const newsHtml = topNews.length ? `<h4 class="qv-h">Top news <a class="small" href="#/team/${t.key}/news" style="float:right;text-transform:none;letter-spacing:0">All news ›</a></h4>${topNews.map(a => `<a class="news" href="${esc(a.link)}" target="_blank" rel="noopener"><div><div class="t">${esc(a.title)}</div><div class="small muted">${ago(a.date)}</div></div></a>`).join('')}` : '';
  const status = pic ? `<div class="qv-status tone-${pic.tone}"><b>${esc(pic.headline)}</b><span>${esc(pic.sub)}</span></div>` : '';

  return `<div class="qv-team" style="--team:${t.primary}"><img src="${esc(teamLogoOn(t))}" alt=""><div><div class="nm">${esc(t.name)}</div><div class="small">${esc(info?.standingSummary || state)}</div></div><div class="rc">${info && (info.w + info.l + info.tie) > 0 ? esc(info.summary) : '—'}<small>Record</small></div></div>
    ${status}${fresh ? lastHtml : ''}${game}${fresh ? '' : lastHtml}${race ? `<div class="racecard" style="margin-top:14px">${race}</div>` : ''}${stand}${newsHtml}
    <div class="row" style="margin-top:14px"><a class="btn small" href="#/team/${t.key}">Team page →</a><a class="btn small" href="#/team/${t.key}/schedule">Full schedule →</a>${t.college ? `<a class="btn small" href="#/team/${t.key}/picture">Rankings →</a>` : ''}</div>`;
}

/** Teams in "what matters now" order: playing right now first, then whoever plays soonest, offseason last. */
async function teamsByActivity(keys = LIVE_KEYS) {
  const gss = await Promise.all(keys.map(k => timeout(safe(API.gameStatus(TEAMS[k]), null), 6000)));
  const rank = i => (gss[i]?.live ? 0 : justFinished(gss[i]?.last) ? 1 : gss[i]?.next ? 2 : 3);
  return keys.map((k, i) => ({ k, live: !!gss[i]?.live, off: !!gss[i] && !gss[i].live && !gss[i].next, r: rank(i), ts: justFinished(gss[i]?.last) && !gss[i]?.live ? -gss[i].last.ts : gss[i]?.next?.ts ?? Infinity })).sort((a, b) => a.r - b.r || a.ts - b.ts);
}
const qvSegHtml = (order, on) => order.map(({ k, live, off }) => `<button data-k="${k}" class="${k === on ? 'on' : ''}"><img src="${esc(teamLogo(TEAMS[k]))}" alt="">${esc(QV_SHORT[k])}${live ? '<span class="lvpill">Live</span>' : off ? ' <span class="dim small">offseason</span>' : ''}</button>`).join('');

/** Game day: what's live, what just ended and what's coming, across every team. Tap a game for the preview, a team for its snapshot. */
async function openQuickView(startKey) {
  if (startKey && TEAMS[startKey]) return openTeamSnapshot(startKey);
  openModal('<div class="qv-head"><div class="small" style="opacity:.8;letter-spacing:.12em;text-transform:uppercase">' + esc(new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })) + '</div><h2>⚡ Game day</h2></div><div class="pl-body qv" id="gdBody">' + spinner('Checking every schedule…') + '</div>');
  const draw = async () => {
    const stats = await Promise.all(LIVE_KEYS.map(async k => { const t = TEAMS[k]; const [gs, pic] = await Promise.all([timeout(safe(API.gameStatus(t), null), 8000), timeout(safe(API.picture(t), null), 8000)]); return { k, t, gs, pic }; }));
    const el = $('#gdBody'); if (!el) return;
    const a = agenda(stats), sec = (h, body) => body ? '<h4 class="qv-h">' + h + '</h4>' + body : '';
    const big = ({ t, g }, fin) => '<div class="gdcard' + (fin ? ' fin' : ' live') + '" role="link" data-game="' + gameRef(t, g) + '" style="--c1:' + t.primary + '"><span class="' + (fin ? 'qv-tag' : 'badge live') + '">' + (fin ? 'Final' : 'Live') + '</span><img src="' + teamLogo(t) + '" alt=""><b>' + esc(t.nick) + ' ' + (fin ? '<span class="' + (g.result === 'W' ? 'win' : 'loss') + '">' + g.result + ' ' + g.ourScore + '–' + g.oppScore + '</span>' : (g.ourScore ?? 0) + '–' + (g.oppScore ?? 0)) + '</b><span class="small muted">' + (g.home ? 'vs' : 'at') + ' ' + esc(g.opp.short || g.opp.name) + ' · ' + esc(fin ? playedTxt(g.date) : g.detail) + '</span>' + (fin ? ytLink(g.home ? g.opp.name : t.name, g.home ? t.name : g.opp.name, g.date, 'Highlights') : watchLink(g.tv)) + '</div>';
    el.innerHTML = sec('Live now', a.live.map(x => big(x, false)).join('')) + sec('Just finished', a.finals.map(x => big(x, true)).join(''))
      + sec('Coming up', a.next.length ? '<div class="upl">' + a.next.map(agendaRow).join('') + '</div>' : '<div class="muted small">Nothing on the schedule in the next two weeks.</div>')
      + (() => { const recent = stats.flatMap(({ t, gs }) => (gs?.games || []).filter(g => g.state === 'post' && g.result && g.stype !== 1).slice(-4).map(g => ({ t, g }))).filter(x => !a.finals.some(f => f.g.id === x.g.id)).sort((p, q) => q.g.ts - p.g.ts).slice(0, 6); return recent.length ? '<h4 class="qv-h">Recent results <a class="small" href="#/scores" style="float:right;text-transform:none;letter-spacing:0">All scores ›</a></h4>' + recent.map(({ t, g }) => '<div class="screw" data-game="' + gameRef(t, g) + '" style="--c1:' + t.primary + '"><img src="' + teamLogo(t) + '" alt=""><span class="sn"><b>' + esc(t.nick) + '</b><span class="small muted">' + (g.home ? 'vs' : 'at') + ' ' + esc(g.opp.short || g.opp.name) + ' · ' + esc(fmtDate(g.date, { month: 'short', day: 'numeric' })) + '</span></span><span class="ss"><b class="' + (g.result === 'W' ? 'win' : 'loss') + '">' + g.result + ' ' + g.ourScore + '–' + g.oppScore + '</b></span></div>').join('') : ''; })()
      + '<h4 class="qv-h">Team snapshots</h4><div class="gdteams">' + LIVE_KEYS.map(k => { const s = stats.find(x => x.k === k); return '<button data-snap="' + k + '"><img src="' + esc(teamLogo(TEAMS[k])) + '" alt=""><span><b>' + esc(QV_SHORT[k]) + '</b><span class="small muted">' + esc(s?.pic?.offseason ? 'Offseason' : s?.gs?.live ? 'Live now' : s?.gs?.next ? 'Next ' + whenShort(s.gs.next.date, s.gs.next.tbd) : '—') + '</span></span></button>'; }).join('') + '</div><p class="dim small" style="margin-top:8px">A snapshot has the injury report, projected starters, standings and headlines for that team.</p>';
    fillPreviewLines(el);
  };
  await draw();
}
/** One team's full Game day pane, opened as its own layer (swipe or ‹ goes back to the agenda). */
function openTeamSnapshot(k) {
  openModal('<div class="qv-head"><h2>' + esc(QV_SHORT[k]) + '</h2></div><div class="pl-body qv"><div id="qvBox">' + spinner('Loading…') + '</div></div>');
  safe(qvPane(TEAMS[k]), null).then(html => { const b = $('#qvBox'); if (!b) return; b.innerHTML = html || errBox('Could not load this team right now.'); fillPreviewLines(b); });
}
document.addEventListener('click', e => { const b = e.target.closest('[data-snap]'); if (!b) return; e.preventDefault(); openTeamSnapshot(b.dataset.snap); });

document.addEventListener('click', e => { const b = e.target.closest('[data-qv]'); if (!b) return; e.preventDefault(); setMenu?.(false); openQuickView(b.dataset.qv || undefined); });
document.addEventListener('keydown', e => { if (e.key !== 'g' || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return; if (!$('#modalBack').classList.contains('open')) openQuickView(); });
