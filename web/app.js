const $ = selector => document.querySelector(selector);
const main = $('#main');
const dialog = $('#dialog');
const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const icon = name => `<svg class="icon ${name}" aria-hidden="true"><use href="/movies/icons.svg#${name}"/></svg>`;
const control = (name, label, action) =>
  `<button class="control" aria-label="${label}" title="${label}" ${action}>${icon(name)}</button>`;
const link = filters => '#rankings?' + new URLSearchParams(filters);
const avg = (list, key = 'rating') => list.reduce((sum, m) => sum + m[key], 0) / list.length;
// Drawn inline rather than from icons.svg, which browsers cache for a week.
const starPath = 'M12 1.9L15.7 7.8L22.46 9.5L17.99 14.85L18.47 21.8L12 19.2L5.53 21.8L6.01 14.85L1.54 9.5L8.3 7.8Z';
// The star's colour steps with the whole-number rating (1–10); see .s1–.s10 in style.css.
const badge = (text, step) => `<i class="rating s${step}${String(text).length > 3 ? ' long' : ''}">` +
  `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${starPath}"/></svg><data>${text}</data></i>`;
// Ratings and averages show one decimal; a perfect 10 shows as "10". The colour follows the
// number shown, so an average that rounds to 7.0 gets the 7 colour.
const ratingText = value => value === 10 ? '10' : value.toFixed(1);
const ratingStep = value => Math.min(10, Math.max(1, Math.floor(Math.round(value * 10) / 10)));
const rating = value => badge(ratingText(value), ratingStep(value));
// Compact form for running text and dense lists: the number, then a small star in the same colour.
const ratingInline = value => `<i class="rating-inline s${ratingStep(value)}">${ratingText(value)}` +
  `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${starPath}"/></svg></i>`;
const share = n => (100 * n / movies.length).toFixed(1) + '%';
// Whole-point rating bands (1–1.9 … 9–9.9), with perfect 10s in a band of their own.
const bandLabel = value => value === 10 ? '10' : `${Math.floor(value)}–${Math.floor(value)}.9`;
const decade = year => Math.floor(year / 10) * 10;
const normalize = text => text.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
const names = { director:'Director', lead:'Lead', collection:'Collection', studio:'Studio', genre:'Genre',
  band:'Rating', decade:'Decade', format:'Format', year:'Year' };
const once = list => [...new Set(list.filter(Boolean))];
const select = (key, options, value, label) =>
  `<select aria-label="${label}" data-select="${key}">${options.map(([v, name]) =>
    `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select>`;
const movieImage = m => m.poster != null
  ? `<img class="poster" src="/movies/posters/${m.poster}.webp" alt="" loading="lazy">`
  : `<span class="poster placeholder">${icon('film')}${esc(m.title)}</span>`;
const heroSlides = [
  ['shawshank', 'The Shawshank Redemption'],
  ['knight', 'The Dark Knight'],
  ['spider', 'Spider-Man: Across the Spider-Verse'],
  ['empire', 'The Empire Strikes Back']
];
let movies, ranked, decades, bands, hues;
let slide = 0, percent = false;

function prepare(data) {
  movies = data.movies;
  const years = movies.map(m => m.year);
  const first = Math.min(...years), last = Math.max(...years);
  const timeline = [];
  for (let y = decade(first); y <= decade(last); y += 10) timeline.push(y);
  movies.forEach(m => { m.collection = once(m.collections || []); });
  // A collection with a single film stays in the data but is hidden until a second film joins it.
  const sizes = new Map();
  for (const label of movies.flatMap(m => m.collection)) sizes.set(label, (sizes.get(label) || 0) + 1);
  movies.forEach((m, id) => {
    m.id = id;
    m.decade = decade(m.year) + 's';
    m.band = bandLabel(m.rating);
    m.format = m.animated ? 'Animated' : 'Live action';
    m.collection = m.collection.filter(label => sizes.get(label) > 1);
    m.search = normalize([m.title, m.director, m.lead, ...m.collection, m.year].join(' '));
  });
  // Spread pill colours around the colour wheel so neighbouring names look distinct.
  hues = new Map(once(movies.flatMap(m => m.collection)).sort().map((label, i) => [label, Math.round(i * 137.508) % 360]));
  // Tied ratings share a rank, and the next rating skips ahead (1, 1, 1, 1, 5).
  const rank = (list, key) => list.forEach((m, i) => { m[key] = i && list[i-1].rating === m.rating ? list[i-1][key] : i+1; });
  ranked = [...movies].sort((a, b) => b.rating - a.rating);
  rank(ranked, 'rank');
  rank([...movies].sort((a, b) => a.rating - b.rating), 'lowRank');
  decades = timeline.map(y => {
    const group = movies.filter(m => m.decade === y + 's');
    return {label: y + 's', count: group.length, rating: avg(group)};
  });
  const lowest = Math.min(9, Math.floor(ranked.at(-1).rating));
  bands = Array.from({length:11-lowest}, (_, i) => {
    const label = bandLabel(lowest + i);
    return {label, short:lowest+i, step:Math.max(1, lowest+i), count:movies.filter(m => m.band === label).length};
  });
  $('#sync').textContent = `Justin’s Movies  ·  ${movies.length} movies  ·  ${first}–${last}` +
    (data.synced ? `  ·  Synced ${new Date(data.synced).toLocaleString(undefined, {dateStyle:'medium', timeStyle:'short'})}` : '');
}

function hero() {
  const stats = [
    ['film', movies.length, '', 'Movies watched', '#rankings'],
    ['star', avg(movies).toFixed(1), '/ 10', 'Average rating', '#rankings'],
    ['trophy', movies.filter(m => m.rating >= 9).length, '', 'Rated 9 or higher', '#rankings'],
    ['heart', movies.filter(m => m.favorite).length, '', 'Favorites', '#favorites']
  ];
  const [image, title] = heroSlides[slide];
  const film = movies.find(m => m.title === title);
  return `<section class="hero ${image}">
    <div class="hero-body">
      <h1>Movie Dashboard</h1>
      <div class="stats">${stats.map(([symbol, value, unit, label, href]) =>
        `<a href="${href}"><div>${icon(symbol)}${value}<small>${unit}</small></div>${label}</a>`).join('')}</div>
    </div>
    <div class="still">
      <div class="caption">
        ${film ? `<button data-film="${film.id}">${title} <span>${film.year}</span></button>` : `<span>${title}</span>`}
        <div class="pair">${control('chevron-left','Previous featured film','data-slide="-1"')}
        ${control('chevron-right','Next featured film','data-slide="1"')}</div>
      </div>
    </div>
  </section>`;
}

// HTML hit areas keep the chart keyboard accessible. The line shares the bars'
// percentage coordinates but has its own fixed 0–10 scale.
function chart(key) {
  const time = key === 'decade';
  const data = time ? decades : bands;
  const maximum = Math.max(...data.map(d => d.count));
  const step = time ? Math.ceil(maximum/50)*10 : Math.ceil((maximum+1)/40)*10;
  const ticks = time ? 5 : 4;
  const top = ticks * step;
  const label = n => !time && percent ? share(n) : n;
  const points = data.map((d,i) => [100*(i+.5)/data.length, 100-d.rating*10]);
  const segments = points.slice(1).map(([x,y],i) =>
    Number.isFinite(y+points[i][1]) ? `M${points[i].join(' ')}L${x} ${y}` : '').join('');
  return `<article class="panel chart ${key}">
    <div class="panel-header"><h2>${time ? 'Movies by decade' : 'Rating distribution'}</h2>
      ${control('expand','Expand ' + (time ? 'decade chart' : 'rating chart'), `data-expand="${key}"`)}</div>
    <div class="chart-tools">${time ?
      `<span class="legend"><b></b>Movies watched</span><span class="legend"><b class="line"></b>Avg. rating</span>` :
      `<span class="legend"><b></b>${percent ? 'Share of movies' : 'Movies watched'}</span>
      <div class="switch"><button data-pct="0" aria-pressed="${!percent}">Count</button><button data-pct="1" aria-pressed="${percent}">%</button></div>`}
    </div>
    <div class="plot" style="--bins:${data.length}">
      ${Array.from({length:ticks+1},(_,i) => `<div class="gridline" style="bottom:${100*i/ticks}%">
        <span>${label(i*step)}</span>${time ? `<span>${i*2}</span>`:''}</div>`).join('')}
      ${data.map((d,i) => {
        const extra = time ? (d.count ? `Avg. rating: ${rating(d.rating)}` : 'No movies') : `${share(d.count)} of movies`;
        const bucket = time ? d.label : 'Rated ' + d.label;
        const spoken = time && d.count ? `Average rating: ${d.rating.toFixed(1)}` : extra;
        return `<a class="bin" href="${link({[key]:d.label})}" aria-label="${bucket}: ${d.count} movies. ${spoken}">
          <span class="bar" style="height:${100*d.count/top}%">${time ? '' : `<strong>${label(d.count)}</strong>`}</span>
          ${time && d.count ? `<b class="dot" style="top:${points[i][1]}%"></b>` : ''}
          <span class="axis">${time ? `<span>${String(d.label).slice(0,2)}</span>${String(d.label).slice(2)}` : badge(d.short, d.step)}</span>
          <span class="tip" style="--offset:${i<2?0:i>=data.length-2?100:50}%"><b>${bucket}</b> · ${d.count} movies<br>${extra}</span>
        </a>`;
      }).join('')}
      ${time ? `<svg class="curve" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="${segments}" vector-effect="non-scaling-stroke"/></svg>`:''}
    </div>
  </article>`;
}

function openChart(key) {
  const time = key === 'decade';
  const data = time ? decades : bands;
  openDialog(`<h2 id="dialog-title">${time ? 'Movies by decade' : 'Rating distribution'}</h2>
    ${chart(key)}
    <div class="breakdown"><div><b>${time?'Decade':'Rating'}</b><b>Movies</b><b>Share</b>${time?'<b>Avg. rating</b>':''}</div>
    ${data.map(d => `<a href="${link({[key]:d.label})}"><span>${time ? d.label : `${badge(d.short, d.step)} <small>${d.label}</small>`}</span><span>${d.count}</span>
      <span>${share(d.count)}</span>${time?`<span>${d.count ? rating(d.rating) : '—'}</span>`:''}</a>`).join('')}</div>`, 'wide');
}

function shelf(bottom) {
  const films = bottom ? [...movies].sort((a,b) => a.rating - b.rating) : ranked;
  return `<section class="shelf ${bottom?'low':''}">
    <div class="section-head"><h2>${bottom?'Bottom':'Top'} 10</h2>
      <a class="text-link" href="${link({sort:bottom?'low':'high'})}">All rankings</a>
      <div class="pair">${control('chevron-left',`Previous ${bottom?'bottom':'top'} 10 movies`,'data-scroll="-1"')}
      ${control('chevron-right',`Next ${bottom?'bottom':'top'} 10 movies`,'data-scroll="1"')}</div>
    </div>
    <div class="posters">${films.slice(0,10).map((m,i) =>
      `<div class="tile-wrap"><button class="tile" data-film="${m.id}">
        ${movieImage(m)}<span class="position">${bottom ? m.lowRank : m.rank}</span>
        <strong>${esc(m.title)}</strong>
        <span class="tile-sub">${m.year} <b>${rating(m.rating)}</b></span>
      </button>${m.rating === 10 || m.favorite ? `<span class="tile-tags">${m.rating === 10 ? perfectTag() : ''}${m.favorite ? favTag() : ''}</span>` : ''}</div>`).join('')}</div>
  </section>`;
}

function updateShelf(section) {
  const rail = section.querySelector('.posters');
  section.querySelector('[data-scroll="-1"]').disabled = rail.scrollLeft < 2;
  section.querySelector('[data-scroll="1"]').disabled = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 2;
}

// Movies can belong to several groups, so m[field] is a list.
function groups(field) {
  const map = new Map();
  for (const m of movies) {
    for (const label of m[field]) {
      if (!map.has(label)) map.set(label, []);
      map.get(label).push(m);
    }
  }
  return Array.from(map, ([label, list]) => ({label, count:list.length, rating:avg(list),
    films:list.sort((a,b) => b.rating - a.rating)}));
}

const pills = list => list.map(label => `<span class="pill" style="--hue:${hues.get(label)}">${esc(label)}</span>`).join('');

function overview() {
  main.innerHTML = `${hero()}<div class="wrap dashboard">
    <section class="grid">${chart('decade')}${chart('band')}</section>
    ${shelf(false)}${shelf(true)}
  </div>`;
  bindShelves();
}

function bindShelves() {
  document.querySelectorAll('.shelf').forEach(section => {
    section.querySelector('.posters').addEventListener('scroll', () => updateShelf(section));
    updateShelf(section);
  });
}

// A film-festival style olive branch: leaves alternate along an arc, with a few olives.
// The right-hand branch is the same drawing mirrored.
function laurel(side) {
  const leaf = 'M0 0C4 -3.4 10 -3.8 15 0C10 3.8 4 3.4 0 0Z';
  const parts = [];
  for (let i = 0; i < 10; i++) {
    const t = i / 9, angle = (128 + t * 102) * Math.PI / 180;
    const x = 60 + 50 * Math.cos(angle), y = 62 + 50 * Math.sin(angle);
    const tangent = Math.atan2(Math.cos(angle), -Math.sin(angle)) * 180 / Math.PI;
    const scale = (1.15 - t * .4).toFixed(2);
    const tilt = i === 9 ? [0] : [-42, 42];
    for (const turn of tilt) parts.push(`<path d="${leaf}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(tangent + turn).toFixed(1)}) scale(${scale})"/>`);
    if (i % 3 === 1) parts.push(`<circle class="olive" cx="${(x + 7*Math.cos(angle+.5)).toFixed(1)}" cy="${(y + 7*Math.sin(angle+.5)).toFixed(1)}" r="2.6"/>`);
  }
  const stem = `<path class="stem" d="M${(60+50*Math.cos(2.234)).toFixed(1)} ${(62+50*Math.sin(2.234)).toFixed(1)}A50 50 0 0 1 ${(60+50*Math.cos(4.014)).toFixed(1)} ${(62+50*Math.sin(4.014)).toFixed(1)}"/>`;
  return `<svg class="laurel ${side}" viewBox="0 0 50 124" aria-hidden="true">${stem}${parts.join('')}</svg>`;
}

// An award rosette: a gold disc with an embossed star and two ribbon tails hanging below.
const medal = `<svg class="medal" viewBox="0 0 64 96" aria-hidden="true">
  <path class="ribbon" d="M19 40L10 92l10-7 8 9 6-46z"/><path class="ribbon alt" d="M45 40l9 52-10-7-8 9-6-46z"/>
  <circle cx="32" cy="32" r="27" fill="url(#medal-gold)"/>
  <circle cx="32" cy="32" r="21.5" fill="none" stroke="#a8730d" stroke-width="1.4" stroke-dasharray="2 2.4"/>
  <path d="${starPath}" transform="translate(17 16.5) scale(1.25)" fill="#b8800f"/></svg>`;

// Links a perfect 10 to the Perfect Movies page. Sits beside a tile's button, not inside it.
const perfectTag = () => `<a class="perfect-tag" href="#perfect">${laurel('left')}Perfect Movie${laurel('right')}</a>`;

function perfectPage() {
  const films = movies.filter(m => m.rating === 10).sort((a,b) => a.year - b.year);
  main.innerHTML = `<div class="perfect">
    <svg width="0" height="0" aria-hidden="true" style="position:absolute"><defs>
      <radialGradient id="medal-gold" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff3b0"/>
        <stop offset=".45" stop-color="#ffcf4a"/><stop offset="1" stop-color="#c88a12"/></radialGradient></defs></svg>
    <section class="podium wrap">
      <div class="crest">${laurel('left')}<div>
        <h1>Perfect Movies</h1></div>${laurel('right')}</div>
      <p class="tagline">Movies I find no fault in. Not necessarily my favorites, but cinematic perfection.</p>
      <p class="tally">${films.length} of ${movies.length} movies · ${share(films.length)} have earned a perfect 10</p>
    </section>
    <div class="wrap laureates">${films.map(m => `<article class="laureate">
      <button data-film="${m.id}" aria-label="${esc(m.title)} (${m.year}), rated 10 out of 10">
        <span class="frame">${movieImage(m).replace('loading="lazy"', '')}</span>${medal}</button>
      <div class="accolade">${laurel('left')}<span>Perfect<b>10</b></span>${laurel('right')}</div>
      <h2>${esc(m.title)}</h2>
      <p>${m.year} · ${esc(m.director)}</p>
    </article>`).join('') || '<p class="tagline">No perfect 10s yet.</p>'}</div>
  </div>`;
}

const heartPath = 'M12 21s-7.4-4.5-9.9-9.2C.4 8.4 2.3 4 6.4 4c2.3 0 3.8 1.3 5.6 3.4C13.8 5.3 15.3 4 17.6 4c4.1 0 6 4.4 4.3 7.8C19.4 16.5 12 21 12 21z';
const heart = cls => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${heartPath}"/></svg>`;
// Pink heart that marks a favorite and links to the Favorites page. The labeled form
// ("♥ Favorite") is for roomier spots like the movie popup.
const favTag = (labeled = false) => `<a class="fav-tag${labeled ? ' labeled' : ''}" href="#favorites"` +
  ` title="One of my favorites" aria-label="One of my favorites. See all favorites">${heart('')}${labeled ? 'Favorite' : ''}</a>`;

function favoritesPage() {
  // Alphabetical, ignoring a leading "The", "A" or "An" (The Dark Knight files under D).
  const sortKey = m => m.title.replace(/^(the|an?)\s+/i, '');
  const films = movies.filter(m => m.favorite)
    .sort((a,b) => sortKey(a).localeCompare(sortKey(b), 'en', {numeric:true, sensitivity:'base'}));
  // Scattered background hearts: [left %, top px, size px, rotation°].
  const floaters = [[8,70,26,-18],[18,220,14,12],[29,40,12,-8],[71,52,16,14],[82,200,28,20],[92,90,12,-12],[61,250,10,8],[40,270,9,-20]];
  main.innerHTML = `<div class="favorites">
    <section class="love wrap">
      ${floaters.map(([x,y,s,r]) => `<span class="floater" style="left:${x}%;top:${y}px;width:${s}px;rotate:${r}deg">${heart('')}</span>`).join('')}
      ${heart('crest-heart')}
      <h1>Favorites</h1>
      <p class="tagline">Good or bad, these movies rule. Each one holds a special place in my heart.</p>
      <p class="tally">${films.length} favorite${films.length === 1 ? '' : 's'}</p>
    </section>
    <div class="wrap fav-grid">${films.map(m => `<article class="fav">
      <button data-film="${m.id}" aria-label="${esc(m.title)} (${m.year})">${movieImage(m)}<span class="fav-tag" aria-hidden="true">${heart('')}</span></button>
      <h2>${esc(m.title)}</h2>
      <p>${m.year} · ${ratingInline(m.rating)}</p>
    </article>`).join('') || '<p class="tagline">No favorites yet.</p>'}</div>
  </div>`;
}

function pageTitle(title, intro) {
  return `<div class="page-title"><h1>${title}</h1><p>${intro}</p></div>`;
}

// One card per collection: a fan of its best posters, its average, a strip with one
// slice per film (coloured like the stars, best to worst), and its peak and low.
// Collection kinds. Anything not listed here is treated as a series. Names must match the
// workbook's Collection column exactly.
const collectionKinds = {
  label: ['Marvel', 'DC', 'Disney Animation', 'Disney Live Action', 'Disney Princess', 'Disney Renaissance',
    'Pixar', 'DreamWorks Animation', 'Illumination', 'Blue Sky', 'Laika', 'Rankin/Bass'],
  universe: ['MCU', 'DCEU', 'Star Wars', 'Wizarding World', 'Sony Spider-Man Universe', 'Spider-Man',
    'X-Men', 'Batman', 'Pokemon', 'Scooby-Doo', 'Looney Tunes']
};
const kindOf = label => Object.keys(collectionKinds).find(kind => collectionKinds[kind].includes(label)) || 'series';

// Posters already shown higher on the page, so nested collections (Star Wars and its
// trilogies) don't repeat the same three posters.
let shownPosters = new Set();

function seriesCard(d) {
  const fresh = d.films.filter(m => !shownPosters.has(m.id));
  const fan = [...fresh, ...d.films.filter(m => shownPosters.has(m.id))].slice(0, 3);
  fan.forEach(m => shownPosters.add(m.id));
  const order = fan.length === 3 ? [1, 0, 2] : [0, 1]; // best film sits in front, in the middle
  const peak = d.films[0], low = d.films.at(-1);
  return `<a class="series" href="${link({collection:d.label})}">
    <span class="fan n${fan.length}">${order.map((i, k) => `<span class="leaf p${k}">${movieImage(fan[i])}</span>`).join('')}</span>
    <span class="series-head"><span><strong>${esc(d.label)}</strong><small>${d.count} movies</small></span>${rating(d.rating)}</span>
    <span class="strip" aria-hidden="true" style="gap:${d.count > 60 ? 0 : d.count > 25 ? 1 : 2}px">${d.films.map(m => `<i class="s${ratingStep(m.rating)}"></i>`).join('')}</span>
    <span class="extremes"><span><small>Peak</small><span>${esc(peak.title)}</span>${ratingInline(peak.rating)}</span>
      <span><small>Low</small><span>${esc(low.title)}</span>${ratingInline(low.rating)}</span></span>
  </a>`;
}

function seriesShelf(title, note, list, limit = 10) {
  return `<section class="shelf series-shelf">
    <div class="section-head"><div><h2>${title}</h2><p>${note}</p></div>
      <div class="pair">${control('chevron-left',`Previous: ${title}`,'data-scroll="-1"')}
      ${control('chevron-right',`Next: ${title}`,'data-scroll="1"')}</div></div>
    <div class="posters series-rail">${list.slice(0, limit).map(seriesCard).join('')}</div>
  </section>`;
}

function collectionsPage() {
  const all = groups('collection');
  const of = kind => all.filter(d => kindOf(d.label) === kind);
  const series = of('series').filter(d => d.count >= 3);
  const best = (a,b) => b.rating-a.rating;
  const spread = d => d.films[0].rating - d.films.at(-1).rating;
  const byName = [...all].sort((a,b) => a.label.localeCompare(b.label));
  shownPosters = new Set();
  main.innerHTML = `<div class="wrap page">${pageTitle('Collections',
      `${all.length} studios, universes and series with two or more films. Select one to see every film in it.`)}
    ${seriesShelf('Franchises & universes', 'Big shared worlds that span several series, best first.', of('universe').sort(best), Infinity)}
    ${seriesShelf('Best series', 'Highest average, three or more films.', [...series].sort(best))}
    ${seriesShelf('Studios & labels', 'House styles and brand lines, best first.', of('label').sort(best), Infinity)}
    ${seriesShelf('All over the map', 'The biggest gap between the best and worst film.', all.filter(d => d.count >= 3).sort((a,b) => spread(b)-spread(a)))}
    ${seriesShelf('Ones to skip', 'Lowest average, three or more films.', [...series].sort((a,b) => a.rating-b.rating))}
    <details class="panel all-groups"><summary><h2>All collections</h2><span>${all.length} · A–Z</span></summary>
      <input type="search" id="group-search" aria-label="Search collections" placeholder="Search collections…">
      <div id="groups"></div></details></div>`;
  const render = query => {
    $('#groups').innerHTML = byName.filter(d => normalize(d.label).includes(normalize(query))).map(d =>
      `<a class="measure" href="${link({collection:d.label})}"><span>${esc(d.label)} <small>(${d.count}) · ${{label:'Studio', universe:'Universe', series:'Series'}[kindOf(d.label)]}</small></span>
      <span class="track"><b style="width:${d.rating*10}%"></b></span><b>${ratingInline(d.rating)}</b></a>`).join('') || '<p>No matches.</p>';
  };
  render('');
  $('#group-search').oninput = e => render(e.target.value);
  bindShelves();
}

function fieldOptions(field, selected) {
  const values = once(movies.flatMap(m => m[field])).sort((a,b) => String(a).localeCompare(String(b),'en',{numeric:true}));
  return select(field, [['', 'All ' + ({genre:'genres',director:'directors',collection:'collections',decade:'decades',band:'ratings',format:'formats'})[field]],
    ...values.map(v => [v,field==='band'?v + ' ★':v])], selected, names[field]);
}

function rankings(params) {
  const fields = ['genre','director','collection','decade','band','format'];
  const filters = [...params].filter(([k]) => Object.hasOwn(names,k));
  let list = movies.filter(m => filters.every(([key,value]) => [m[key]].flat().includes(value)));
  const sort = params.get('sort') || 'high';
  const sorts = {low:(a,b)=>a.rating-b.rating,
    title:(a,b)=>a.title.localeCompare(b.title), newest:(a,b)=>b.year-a.year, oldest:(a,b)=>a.year-b.year};
  list.sort(Object.hasOwn(sorts,sort) ? sorts[sort] : (a,b)=>b.rating-a.rating);
  const extra = filters.filter(([k]) => !fields.includes(k));
  main.innerHTML = `<div class="wrap page">${pageTitle('Movie rankings', `Browse the collection or select a movie for its full details.`)}
    <div class="filters">${fields.map(k => fieldOptions(k, params.get(k))).join('')}
    ${select('sort',[['high','Highest rated'],['low','Lowest rated'],['newest','Newest first'],['oldest','Oldest first'],['title','Title A–Z']],sort,'Sort movies')}</div>
    <div class="results-info"><b>${list.length} movie${list.length===1?'':'s'}</b>
      ${extra.map(([k,v]) => `<span>${names[k]}: ${esc(v)}</span>`).join('')}
      ${filters.length?'<a class="text-link" href="#rankings">Clear filters ×</a>':''}</div>
    <div class="panel results"><div class="result head"><span>Rank</span><span>Movie</span><span>Director</span><span>Genre</span><span>Collections</span><span>Rating</span></div>
    <div id="rows"></div></div><div id="more"></div></div>`;
  let shown = 0;
  function more() {
    $('#rows').insertAdjacentHTML('beforeend', list.slice(shown,shown+40).map(m =>
      // The title button's hit area covers the whole row, so the Perfect Movie link can sit beside it.
      `<div class="result"><span>${m.rank}</span>
      <span>${movieImage(m)}<span class="title-stack"><span class="title-line"><button class="open" data-film="${m.id}"><strong>${esc(m.title)}<small>${m.year}</small></strong></button>${m.favorite ? favTag() : ''}</span>${m.rating === 10 ? perfectTag() : ''}</span></span>
      <span>${esc(m.director)}</span><span>${esc(m.genre)}</span><span class="pills">${pills(m.collection)}</span>
      <b>${rating(m.rating)}</b></div>`).join(''));
    shown += 40;
    $('#more').innerHTML = shown < list.length ? '<button class="outline">Show more movies</button>' : '';
    if (!list.length) $('#rows').innerHTML = '<p>No matching movies. Try clearing a filter.</p>';
  }
  more();
  $('#more').onclick = more;
}

function openDialog(html, type) {
  dialog.className = type;
  dialog.innerHTML = control('x','Close','data-close') + html;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

function details(m) {
  openDialog(`<div class="details">${movieImage(m)}<div>
    <div class="rank">Rank #${m.rank}${m.rating === 10 ? perfectTag() : ''}${m.favorite ? favTag(true) : ''}</div>
    <h2 id="dialog-title">${esc(m.title)}</h2>
    <p>${m.year} · ${m.format}</p>
    <div class="scores"><b>${rating(m.rating)}<small>/ 10</small></b></div>
    <dl>${['director','lead','genre','studio','collection'].filter(k => m[k]?.length).map(k =>
      `<dt>${names[k]}${m[k].length > 1 && Array.isArray(m[k]) ? 's' : ''}</dt><dd>${[m[k]].flat().map(v => `<a href="${link({[k]:v})}">${esc(v)}</a>`).join(', ')}</dd>`).join('')}</dl>
    </div></div>`, 'detail');
}

function search() {
  openDialog(`<h2 id="dialog-title">Search movies</h2>
    <input type="search" id="query" placeholder="Title, director, lead, collection or year" aria-label="Search movies" autocomplete="off">
    <div id="matches"></div>`, 'finder');
  function find() {
    const query = normalize($('#query').value);
    const matches = ranked.filter(m => m.search.includes(query));
    matches.sort((a,b) => Number(normalize(b.title).includes(query))-Number(normalize(a.title).includes(query)));
    $('#matches').innerHTML = `<p>${query?`${matches.length} matches`:'Top rated'}</p>` +
      matches.slice(0,query?100:6).map(m => `<button data-film="${m.id}">${movieImage(m)}
        <span>${esc(m.title)}<small>${m.year} · ${esc(m.director)}</small></span><b>${rating(m.rating)}</b></button>`).join('');
  }
  $('#query').focus();
  $('#query').oninput = find;
  $('#query').onkeydown = e => { if (e.key==='Enter') $('#matches button')?.click(); };
  find();
}

function route() {
  dialog.close();
  const [page, query] = location.hash.slice(1).split('?');
  const name = page === 'franchises' ? 'collections' : page; // old links
  const active = [...document.querySelectorAll('nav a')].find(a => a.hash === '#'+name) || $('nav a');
  for (const a of document.querySelectorAll('nav a')) a.removeAttribute('aria-current');
  active.setAttribute('aria-current','page');
  document.title = active.textContent + ' · Justin’s Movies';
  if (name === 'rankings') rankings(new URLSearchParams(query));
  else if (name === 'collections') collectionsPage();
  else if (name === 'perfect') perfectPage();
  else if (name === 'favorites') favoritesPage();
  else overview();
  window.scrollTo(0,0);
  active.scrollIntoView({block:'nearest',inline:'nearest'});
}

function listen() {
  window.addEventListener('hashchange', route);
  window.addEventListener('resize', () => document.querySelectorAll('.shelf').forEach(updateShelf));
  $('#open-search').onclick = search;
  document.addEventListener('keydown', e => {
    if (e.key==='/' && !dialog.open && !e.target.matches('input,select')) {
      e.preventDefault();
      search();
    }
  });
  document.addEventListener('click', e => {
    const target = e.target.closest('button,a');
    if (e.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) dialog.close();
    }
    if (!target) return;
    const d = target.dataset;
    if (target.tagName === 'A' || 'close' in d) dialog.close();
    if (d.film) details(movies[d.film]);
    if (d.expand) openChart(d.expand);
    if (d.slide) {
      slide = (slide + Number(d.slide) + heroSlides.length) % heroSlides.length;
      $('.hero').outerHTML = hero();
      $(`[data-slide="${d.slide}"]`).focus({preventScroll:true});
    }
    if (d.scroll) {
      const rail = target.closest('.shelf').querySelector('.posters');
      rail.scrollBy({left:Number(d.scroll)*rail.clientWidth,
        behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    }
    if (d.pct) {
      percent = d.pct === '1';
      document.querySelectorAll('.chart.band').forEach(c => {c.outerHTML = chart('band');});
      $(`${dialog.open?'dialog':'main'} [data-pct="${d.pct}"]`).focus({preventScroll:true});
    }
  });
  document.addEventListener('change', e => {
    const key = e.target.dataset.select, value = e.target.value;
    if (!key) return;
    const params = new URLSearchParams(location.hash.split('?')[1]);
    if (value) params.set(key,value); else params.delete(key);
    location.hash = link(params);
  });
}

try {
  const response = await fetch('/movies/data.json');
  prepare(await response.json());
  listen();
  route();
} catch (error) {
  console.error(error);
  main.innerHTML = '<p class="wrap loading">Unable to load the collection. <a href="">Reload</a></p>';
}
