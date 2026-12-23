/* Team news: a "Top news" card on the Overview (lead story + next few) and a full News tab.
   Stories that ESPN tags to this team come first; everything else in the team feed goes under "Around the league". */

/** What each team's coverage should be about at this point of its year. */
function newsTheme(t, now = new Date()) {
  const m = now.getMonth() + 1;
  if (t.college && offFlag(t.key)) return { title: t.sport === 'football' ? 'Recruiting and offseason' : 'Offseason news', off: true, re: /recruit|commit|sign(ing|ee|s|ed)?\b|class|portal|transfer|coordinator|staff|hire|NFL draft|declar|return(ing|s)?\b|spring|five-star|four-star|enroll|extension|contract/i };
  if (t.key === 'iufb') return m >= 11 || m === 1 ? { title: 'Big Ten and playoff race', league: true, re: /playoff|\bCFP\b|bubble|bracket|committee|anger index|big ten (title|champ|football)|title game|conference championship|clinch|bowl|AP (poll|top)|top 25/i }
    : m >= 8 ? { title: 'Top news', re: /big ten|\bCFP\b|playoff|top 25|AP poll|rankings/i } : { title: 'Offseason news', off: true, re: /portal|transfer|recruit|commit|spring|coach|schedule/i };
  if (t.key === 'iubb') return m === 3 || (m === 4 && now.getDate() < 10) ? { title: 'March Madness watch', re: /march madness|ncaa tournament|bracket|selection sunday|big ten/i }
    : m >= 11 || m <= 2 ? { title: 'Top news', re: /bracketology|AP (poll|top)|top 25|big ten|march madness|tournament/i } : { title: 'Offseason news', off: true, re: /portal|transfer|recruit|commit|coach|schedule|eligib/i };
  if (t.league === 'mlb') return m >= 11 || m <= 2 ? { title: 'Offseason moves', off: true, re: /free agen|trade|sign|deal|hire|manager|coach|extension|non-tender|lockout|arbitration|rumor|offseason|contract|roster/i } : { title: 'Top news', re: /injur|trade|deadline|wild card|NL East|playoff|rotation/i };
  if (t.league === 'nfl') return m >= 9 || m === 1 ? { title: 'Top news', re: /injur|concussion|quarterback|\bQB\b|NFC East|playoff|draft order|start(s|ing)?\b/i } : { title: 'Offseason news', off: true, re: /free agen|draft|trade|sign|contract|cap|roster|camp/i };
  return m >= 10 || m <= 6 ? { title: 'Top news', re: /injur|\bout\b|questionable|MRI|trade|NBA Cup|East(ern)? |playoff|seed/i } : { title: 'Offseason news', off: true, re: /free agen|draft|trade|sign|contract|cap|roster/i };
}
const NEWS_NAME = { eagles: /eagles|philadelphia/i, phillies: /phillies|\bphils\b|philadelphia/i, sixers: /sixers|76ers|philadelphia/i, iufb: /indiana|hoosiers|cignetti|\bIU\b/i, iubb: /indiana|hoosiers|devries|\bIU\b/i };
const NEWS_NOISE = /betting|best bets|\bbet\b|prop|parlay|fantasy|uniform|arrivals|troll|trophies|360-degree|all-time winners|survivor|\bFCS\b|perfect coach|how to watch|matchups through the years/i;
/** Order a team's stories by how much they matter right now: about us, on this month's theme, fresh, and not filler. */
function rankNews(t, list, gs, now = Date.now()) {
  const th = newsTheme(t), name = NEWS_NAME[t.key], seen = new Set(), lastTs = gs?.last?.ts || 0;
  return list.filter(a => a.title && !seen.has(a.link) && seen.add(a.link) && (a.src !== 'league' || a.tagged || th.league)).map(a => {
    const time = new Date(a.date).getTime(), days = Math.max(0, (now - time) / 864e5), noise = NEWS_NOISE.test(a.title) || (t.college && !th.off && /five-star|recruit|NFL draft|mock draft|big board|draft questions|2027 class/i.test(a.title));
    const named = name.test(a.title), theme = th.re.test(a.title), focused = a.tagged && a.teams <= 3;
    let s = (a.tagged ? 2 : 0) + (focused ? 3 : 0) + (named ? 4 : name.test(a.desc || '') ? 2 : 0) + (theme ? 4 : th.re.test(a.desc || '') ? 1.5 : 0) - Math.min(14, days * (th.off ? 0.8 : 1.3)) - (noise ? 8 : 0) - (/media/i.test(a.type) ? 1.5 : 0);
    if (/^preview$/i.test(a.type) && lastTs > time) s -= 10;                                  // that game has been played
    if (/^recap$/i.test(a.type) && a.tagged) s += lastTs && time > lastTs && now - time < 2 * 864e5 ? 3 : days > 4 ? -5 : 0;
    if (th.off && /^(recap|preview)$/i.test(a.type)) s -= 8;
    const topic = /playoff|\bCFP\b|bubble|committee|anger index/i.test(a.title) && t.key === 'iufb' && !th.off ? 'CFP race' : /big ten (title|champ)|title game|conference champ|clinch/i.test(a.title) && t.college ? 'Big Ten race' : /bracketology/i.test(a.title) ? 'Bracketology'
      : /injur|concussion|\bMRI\b|hamstring|\billness\b|\bIR\b|\bout (vs|against|for)/i.test(a.title) ? 'Injuries' : t.college && th.off && /portal|transfer/i.test(a.title) ? 'Portal' : t.college && th.off && /recruit|commit|signee|signing|class|five-star|four-star/i.test(a.title) ? 'Recruiting' : th.off && /free agen|trade|sign|deal|hire|extension/i.test(a.title) ? 'Moves' : '';
    return { ...a, score: s, theme, noise, topic, keep: !noise && (a.tagged || (theme && /big ten|playoff|bCFPb|bubble|committee/i.test(a.title))) && s > -4 };
  }).sort((a, b) => b.score - a.score);
}
const NEWS_KIND = a => a.topic || (/^(preview|recap)$/i.test(a.type || '') ? capFirstWord(a.type) : '');
const capFirstWord = s => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

function newsLead(a, t) {
  return `<a class="feature nlead" href="${esc(a.link)}" target="_blank" rel="noopener" style="background-image:url('${esc(a.img || '')}')"><div class="in">
    <span class="badge">${esc([NEWS_KIND(a), ago(a.date)].filter(Boolean).join(' · '))}</span>
    <div class="t">${esc(a.title)}</div>${a.desc ? `<div class="d">${esc(a.desc)}</div>` : ''}</div></a>`;
}
function newsRow(a) {
  return `<a class="news" href="${esc(a.link)}" target="_blank" rel="noopener">${a.img ? `<img src="${esc(a.img)}" alt="" loading="lazy">` : ''}<div><div class="t">${esc(a.title)}</div>${a.desc ? `<div class="nd small muted">${esc(a.desc)}</div>` : ''}<div class="small muted">${[NEWS_KIND(a) ? `<b class="nk">${esc(NEWS_KIND(a))}</b>` : '', ago(a.date)].filter(Boolean).join(' · ')}</div></div></a>`;
}
/** The stories that matter (already ranked), then everything else by date. */
function newsSplit(list) {
  const byNew = (a, b) => new Date(b.date) - new Date(a.date);
  const mine = list.filter(a => a.keep), rest = list.filter(a => !a.keep).sort(byNew);
  return mine.length ? { top: mine, rest } : { top: list, rest: [] };
}

/** Offseason teams: the story is the moves, not the last box score. Newest team-tagged headlines as compact rows. */
function offNewsRows(t, list, n = 3) {
  if (list == null) return `<div class="offrow dim">Loading the latest moves…</div>`;
  const top = list.length ? newsSplit(list).top.slice(0, n) : [];
  if (!top.length) return `<div class="offrow dim">No offseason headlines right now. <a href="#/team/${t.key}/news">News ›</a></div>`;
  return top.map(a => `<a class="offrow" href="${esc(a.link)}" target="_blank" rel="noopener"><span class="t">${esc(a.title)}</span><span class="dim small">${ago(a.date)}</span></a>`).join('');
}

/** Overview card: the lead story with its picture, then the next three headlines. */
function overviewNews(t, el, list, title = 'Top news') {
  if (!el) return;
  if (!list?.length) { el.innerHTML = `<h3>${esc(title)}</h3>${errBox('No headlines right now.')}`; return; }
  const { top } = newsSplit(list), lead = top.find(a => a.img) || top[0], more = top.filter(a => a !== lead).slice(0, 3);
  el.innerHTML = `<div class="row between"><h3 style="margin:0">${esc(title)}</h3><a class="small" href="#/team/${t.key}/news">All ${esc(t.nick)} news ›</a></div>
    <div class="nlead-wrap">${newsLead(lead, t)}</div>${more.map(newsRow).join('')}`;
}

async function tabNews(t, { mount, alive }) {
  const list = await safe(API.news(t, 40), []); if (!alive()) return;
  mount.innerHTML = list.length ? newsTabHtml(t, list) : errBox('No headlines are available right now. Try again in a few minutes.');
}
function newsTabHtml(t, list) {
  const { top, rest } = newsSplit(list), lead = top.find(a => a.img) || top[0], next = top.filter(a => a !== lead);
  return `<div class="split"><div class="stack">
      <div class="card ntop"><h3>${esc(newsTheme(t).title)}</h3>${newsLead(lead, t)}</div>
      ${next.length ? `<div class="card"><h3>More ${esc(t.nick)} news</h3>${next.slice(0, 12).map(newsRow).join('')}</div>` : ''}
    </div><div class="stack">
      ${rest.length ? `<div class="card"><h3>Around the ${t.college ? 'NCAA' : LEAGUES[t.league]?.short || 'league'}</h3>${rest.slice(0, 10).map(newsRow).join('')}</div>` : ''}
      <div class="card"><h3>More coverage</h3><div class="col" style="gap:8px"><a class="btn small" href="${esc(t.official)}" target="_blank" rel="noopener">${esc(t.nick)} official site ↗</a><a class="btn small" href="#/team/${t.key}/injuries">Injury report →</a><a class="btn small" href="#/team/${t.key}/schedule">Schedule &amp; results →</a></div></div>
    </div></div><p class="disc">Headlines from ESPN, ordered by what matters most for the team right now, refreshed every few minutes. Stories open on ESPN.</p>`;
}

/* ---------- Home "Top news" + the all-teams News page ---------- */
const teamBadge = k => `<span class="tbadge"><img src="${esc(teamLogo(TEAMS[k]))}" alt="">${esc(TEAMS[k].nick)}</span>`;
/** Newest story per team first (so every team gets a voice), then the rest by date. */
function newsRoundup(lists, keys = LIVE_KEYS) {
  const tops = keys.map((k, i) => newsSplit(lists[i] || []).top), firsts = tops.map(t => t[0]).filter(Boolean);
  const rest = tops.flatMap(t => t.slice(1)).sort((a, b) => new Date(b.date) - new Date(a.date));
  return [...firsts.sort((a, b) => new Date(b.date) - new Date(a.date)), ...rest];
}
function homeNewsHtml(el, lists) {
  if (!el) return;
  const all = newsRoundup(lists);
  if (!all.length) { el.innerHTML = errBox('Headlines are unavailable right now.'); return; }
  const lead = all.find(n => n.img) || all[0], rest = all.filter(n => n !== lead).slice(0, 6);
  el.innerHTML = `<div class="mag">
    <a class="feature" href="${esc(lead.link)}" target="_blank" rel="noopener" style="background-image:url('${esc(lead.img || '')}')"><div class="in"><span class="badge">${esc(TEAMS[lead.team].nick)} · ${ago(lead.date)}</span><div class="t">${esc(lead.title)}</div><div class="d">${esc(lead.desc || '')}</div></div></a>
    <div class="card" style="padding:18px 20px">${rest.map(n => `<a class="news" href="${esc(n.link)}" target="_blank" rel="noopener">${n.img ? `<img src="${esc(n.img)}" alt="" loading="lazy">` : ''}<div><div class="t">${esc(n.title)}</div><div class="small muted">${teamBadge(n.team)} · ${ago(n.date)}</div></div></a>`).join('')}
      <div class="row" style="margin-top:14px;gap:8px;flex-wrap:wrap">${LIVE_KEYS.map(k => `<a class="btn small" href="#/news?team=${k}">${esc(TEAMS[k].nick)} ›</a>`).join('')}</div></div></div>`;
}

async function viewNews({ q, mount, alive }) {
  const pick0 = q.team && (TEAMS[q.team] || q.team === 'league') ? q.team : 'all';
  mount.innerHTML = `<div class="hero slim" style="margin-bottom:18px"><div class="tri"><span></span><span></span><span></span></div><h1>News</h1><p class="lede" style="margin:0">What matters most for every team right now. Stories open on ESPN.</p></div>
    <div class="seg nw-seg" id="nwSeg"><button data-k="all">All teams</button><button data-k="league">Around the leagues</button>${LIVE_KEYS.map(k => `<button data-k="${k}"><img src="${esc(teamLogo(TEAMS[k]))}" alt="" width="18" height="18" style="object-fit:contain">${esc(TEAMS[k].nick)}</button>`).join('')}</div>
    <div id="nwBody">${spinner('Loading headlines…')}</div>`;
  const lists = await Promise.all(LIVE_KEYS.map(k => timeout(safe(API.news(TEAMS[k], 40), []), 8000, []))); if (!alive()) return;
  const draw = k => {
    $$('#nwSeg button').forEach(b => b.classList.toggle('on', b.dataset.k === k));
    history.replaceState(history.state, '', k === 'all' ? '#/news' : `#/news?team=${k}`); NAV.cur = location.hash;
    const body = $('#nwBody');
    if (k === 'league') { body.innerHTML = spinner('Loading league headlines…'); leagueHeadlines(5).then(l => { if ($('#nwBody') && $('#nwSeg .on')?.dataset.k === 'league') body.innerHTML = `<div class="card">${leagueNewsHtml(l, 25)}</div><p class="disc">ESPN's top stories in each league from the last two days, big moves first. Fantasy, betting and filler are left out.</p>`; }); return; }
    if (k !== 'all') { const t = TEAMS[k], list = lists[LIVE_KEYS.indexOf(k)]; body.innerHTML = list.length ? newsTabHtml(t, list) : errBox('No headlines right now.'); return; }
    body.innerHTML = `<div class="nw-grid">${LIVE_KEYS.map((key, i) => {
      const t = TEAMS[key], { top } = newsSplit(lists[i] || []); if (!top.length) return '';
      const lead = top.find(a => a.img) || top[0], more = top.filter(a => a !== lead).slice(0, 3);
      return `<div class="card nw-team" style="--team:${t.primary}"><div class="row between"><h3 style="margin:0">${teamBadge(key)}</h3><a class="small" href="#/news?team=${key}">More ›</a></div><div class="nlead-wrap">${newsLead(lead, t)}</div>${more.map(newsRow).join('')}</div>`;
    }).join('')}</div>`;
  };
  $('#nwSeg').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) draw(b.dataset.k); });
  draw(pick0);
}

/* ---------- Around the leagues: the biggest stories in each league we follow ---------- */
const LEAGUE_FEEDS = [['nfl', 'NFL', 'football', 'nfl'], ['nba', 'NBA', 'basketball', 'nba'], ['cbb', 'College hoops', 'basketball', 'mens-college-basketball'], ['cfb', 'College football', 'football', 'college-football'], ['mlb', 'MLB', 'baseball', 'mlb']];
const BIG_NEWS = /trade[ds]?\b|fired|firing|hire[ds]?\b|hiring|sign(s|ed|ing)\b|agree|deal\b|contract|extension|suspen|season-ending|out for (the )?season|torn|ACL|surgery|retir|dies|died|death|arrest|lawsuit|sues|investigat|record|MVP|Heisman|commissioner|lockout|CBA|strike|playoff|bracket|clinch|eliminat|coach|portal|declar|NIL|ruling|Congress|act\b/i;
const NEWS_FILLER = /fantasy|betting|\bbets?\b|odds|prop|parlay|power rankings|mock draft|uniform|mascot|quotes|stockings|wish list|ranking (the|every)|grades?\b|what we're hearing|buzz|watch:|highlights/i;
/** ESPN lists each league's stories in editorial order; keep its fresh, real headlines and lift the big ones. */
async function leagueHeadlines(perLeague = 3) {
  const now = Date.now();
  const res = await Promise.all(LEAGUE_FEEDS.map(async ([key, label, sport, league]) => {
    const j = await safe(getJSON('https://site.api.espn.com/apis/site/v2/sports/' + sport + '/' + league + '/news?limit=40', 300), null);
    return (j?.articles || []).map((a, i) => {
      const age = (now - new Date(a.published)) / 36e5, teams = (a.categories || []).filter(c => c.type === 'team').length;
      const ok = /^(HeadlineNews|Story)$/i.test(a.type || '') && age < 60 && !NEWS_FILLER.test(a.headline || '') && teams < 20;
      const s = ok ? 10 - i * 0.35 - age * 0.12 + (BIG_NEWS.test(a.headline || '') ? 5 : 0) + (/HeadlineNews/i.test(a.type) ? 1.5 : 0) : -99;
      return { key, label, title: a.headline, desc: a.description, date: a.published, img: a.images?.[0]?.url, link: a.links?.web?.href || '#', score: s };
    }).filter(a => a.score > 0).sort((a, b) => b.score - a.score).slice(0, perLeague);
  }));
  const seen = new Set();
  return res.flat().filter(a => !seen.has(a.link) && seen.add(a.link)).sort((a, b) => b.score - a.score);
}
function leagueNewsHtml(list, n = 8) {
  if (!list?.length) return '<div class="muted small">League headlines are unavailable right now.</div>';
  return list.slice(0, n).map(a => '<a class="news" href="' + esc(a.link) + '" target="_blank" rel="noopener">' + (a.img ? '<img src="' + esc(a.img) + '" alt="" loading="lazy">' : '') + '<div><div class="t">' + esc(a.title) + '</div><div class="small muted"><b class="lgtag">' + esc(a.label) + '</b> · ' + ago(a.date) + '</div></div></a>').join('');
}
