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
// Films I haven't seen yet get an empty grey star in place of a rating.
const unrated = () => `<i class="rating unseen" role="img" aria-label="Not seen yet" title="Not seen yet">` +
  `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${starPath}"/></svg></i>`;
const unratedInline = () => `<i class="rating-inline unseen" role="img" aria-label="Not seen yet">` +
  `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${starPath}"/></svg></i>`;
const score = m => m.unseen ? unrated() : rating(m.rating);
// Unseen films sort below every rating.
const sortValue = m => m.unseen ? -1 : m.rating;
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
// A perfect 10's poster glows like its star.
const movieImage = m => m.poster != null
  ? `<img class="poster${m.rating === 10 ? ' glow' : ''}" src="/movies/posters/${m.poster}.webp" alt="" loading="lazy">`
  : `<span class="poster placeholder">${icon('film')}${esc(m.title)}</span>`;
const heroSlides = [
  ['shawshank', 'The Shawshank Redemption'],
  ['knight', 'The Dark Knight'],
  ['spider', 'Spider-Man: Across the Spider-Verse'],
  ['empire', 'The Empire Strikes Back']
];
// `movies` holds only the films I've rated, so every count, average and rank ignores unseen
// ones. `everyone` adds the unseen films, for the Rankings toggle, search and collections.
let movies, unseen, everyone, ranked, bands, hues;
let slide = 0, percent = false;

function prepare(data) {
  movies = data.movies;
  unseen = (data.unseen || []).map(m => ({...m, unseen:true}));
  everyone = [...movies, ...unseen];
  const years = movies.map(m => m.year);
  const first = Math.min(...years), last = Math.max(...years);
  everyone.forEach(m => { m.collection = once(m.collections || []); });
  // A collection with a single film stays in the data but is hidden until a second film
  // (seen or not) joins it.
  const sizes = new Map();
  for (const label of everyone.flatMap(m => m.collection)) sizes.set(label, (sizes.get(label) || 0) + 1);
  everyone.forEach((m, id) => {
    m.id = id;
    m.decade = decade(m.year) + 's';
    m.band = m.unseen ? null : bandLabel(m.rating);
    m.format = m.animated ? 'Animated' : 'Live action';
    m.collection = m.collection.filter(label => sizes.get(label) > 1);
    m.search = normalize([m.title, m.director, m.lead, ...m.collection, m.year].join(' '));
  });
  // Spread pill colours around the colour wheel so neighbouring names look distinct.
  // Collections with two or more seen films come first, so unseen films don't repaint them.
  const seen = new Map();
  for (const label of movies.flatMap(m => m.collection)) seen.set(label, (seen.get(label) || 0) + 1);
  const labels = once(everyone.flatMap(m => m.collection)).sort();
  hues = new Map([...labels.filter(l => seen.get(l) > 1), ...labels.filter(l => !(seen.get(l) > 1))]
    .map((label, i) => [label, Math.round(i * 137.508) % 360]));
  // Tied ratings share a rank, and the next rating skips ahead (1, 1, 1, 1, 5).
  const rank = (list, key) => list.forEach((m, i) => { m[key] = i && list[i-1].rating === m.rating ? list[i-1][key] : i+1; });
  ranked = [...movies].sort((a, b) => b.rating - a.rating);
  rank(ranked, 'rank');
  rank([...movies].sort((a, b) => a.rating - b.rating), 'lowRank');
  const lowest = Math.min(9, Math.floor(ranked.at(-1).rating));
  bands = Array.from({length:11-lowest}, (_, i) => {
    const label = bandLabel(lowest + i);
    return {label, short:lowest+i, step:Math.max(1, lowest+i), count:movies.filter(m => m.band === label).length};
  });
  $('#sync').textContent = `Justin’s Movies  ·  ${movies.length} movies  ·  ${first}–${last}` +
    (data.synced ? `  ·  Synced ${new Date(data.synced).toLocaleString(undefined, {dateStyle:'medium', timeStyle:'short'})}` : '');
}

// One figure per tab, each linking to it.
function hero() {
  const stats = [
    ['list-ordered', movies.length, 'Movies ranked', '#rankings'],
    ['layers', listedCollections().length, 'Collections', '#collections'],
    ['award', movies.filter(m => m.rating === 10).length, 'Perfect movies', '#perfect'],
    ['heart', movies.filter(m => m.favorite).length, 'Favorites', '#favorites']
  ];
  const [image, title] = heroSlides[slide];
  const film = movies.find(m => m.title === title);
  return `<section class="hero ${image}">
    <div class="hero-body">
      <h1>Movie Dashboard</h1>
      <div class="stats">${stats.map(([symbol, value, label, href]) =>
        `<a href="${href}"><div>${symbol === 'heart' ? heart('icon heart filled') : icon(symbol)}${value}</div>${label}</a>`).join('')}</div>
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

// Ratings in whole-number bands, each bar in its star colour. The dashed line marks the
// average. HTML hit areas keep the chart keyboard accessible.
function chart() {
  const maximum = Math.max(...bands.map(d => d.count));
  const step = Math.ceil((maximum+1)/40)*10, ticks = 4, top = ticks * step;
  const label = n => percent ? share(n) : n;
  const sorted = movies.map(m => m.rating).sort((a,b) => a-b);
  const middle = sorted.length >> 1;
  const median = sorted.length % 2 ? sorted[middle] : (sorted[middle-1] + sorted[middle]) / 2;
  const mean = avg(movies);
  // Band i covers [short, short+1), so the average sits that far across the plot.
  const meanAt = 100 * (mean - bands[0].short) / bands.length;
  return `<article class="panel chart">
    <div class="panel-header"><h2>Rating distribution</h2>
      ${control('expand','Expand rating chart','data-expand')}</div>
    <div class="chart-tools">
      <dl class="summary"><div><dt>Average</dt><dd>${ratingInline(mean)}</dd></div>
        <div><dt>Median</dt><dd>${ratingInline(median)}</dd></div></dl>
      <div class="switch"><button data-pct="0" aria-pressed="${!percent}">Count</button><button data-pct="1" aria-pressed="${percent}">%</button></div>
    </div>
    <div class="plot" style="--bins:${bands.length}">
      ${Array.from({length:ticks+1},(_,i) => `<div class="gridline" style="bottom:${100*i/ticks}%"><span>${label(i*step)}</span></div>`).join('')}
      <span class="mean" style="left:${meanAt}%" aria-hidden="true"><span>Avg ${mean.toFixed(1)}</span></span>
      ${bands.map((d,i) => `<a class="bin s${d.step}" href="${link({band:d.label})}" aria-label="Rated ${d.label}: ${d.count} movies, ${share(d.count)}">
          <span class="bar" style="height:${100*d.count/top}%"><strong>${label(d.count)}</strong></span>
          <span class="axis">${badge(d.short, d.step)}</span>
          <span class="tip" style="--offset:${i<2?0:i>=bands.length-2?100:50}%"><b>Rated ${d.label}</b> · ${d.count} movies<br>${share(d.count)} of movies</span>
        </a>`).join('')}
    </div>
  </article>`;
}

function openChart() {
  openDialog(`<h2 id="dialog-title">Rating distribution</h2>
    ${chart()}
    <div class="breakdown"><div><b>Rating</b><b>Movies</b><b>Share</b></div>
    ${bands.map(d => `<a href="${link({band:d.label})}"><span>${badge(d.short, d.step)} <small>${d.label}</small></span><span>${d.count}</span>
      <span>${share(d.count)}</span></a>`).join('')}</div>`, 'wide');
}

function updateShelf(section) {
  const rail = section.querySelector('.posters');
  section.querySelector('[data-scroll="-1"]').disabled = rail.scrollLeft < 2;
  section.querySelector('[data-scroll="1"]').disabled = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 2;
}

// Movies can belong to several groups, so m[field] is a list. `films` are the seen ones (best
// first) and drive count and rating; `rest` are unseen (oldest first) and never count.
function groups(field) {
  const map = new Map();
  for (const m of everyone) {
    for (const label of m[field]) {
      if (!map.has(label)) map.set(label, []);
      map.get(label).push(m);
    }
  }
  return Array.from(map, ([label, list]) => {
    const films = list.filter(m => !m.unseen).sort((a,b) => b.rating - a.rating);
    return {label, count:films.length, total:list.length, rating:films.length ? avg(films) : 0, films,
      rest:list.filter(m => m.unseen).sort((a,b) => a.year - b.year)};
  });
}

// Collections with at least one seen film: the ones the Collections page lists.
const listedCollections = () => groups('collection').filter(d => d.count >= 1);
// Started (one or two seen) with three or more films in all. Closest to done first.
const unfinishedCollections = list => list.filter(d => d.total >= 3 && d.count >= 1 && d.count < 3)
  .sort((a,b) => a.rest.length - b.rest.length || b.rating - a.rating);
const byRating = (a,b) => b.rating - a.rating;

const pills = list => list.map(label => `<span class="pill" style="--hue:${hues.get(label)}">${esc(label)}</span>`).join('');

// The Overview previews each tab: Rankings (ratings chart, what's next, top and bottom 10),
// Collections, Perfect Movies and Favorites, each with a link to the full page.
function overview() {
  const collections = listedCollections();
  shownPosters = new Set();
  main.innerHTML = `${hero()}<div class="wrap dashboard">
    <section class="grid lead-row">${chart()}${upNext()}</section>
    <section class="grid boards">${rankPreview(false)}${rankPreview(true)}</section>
    ${seriesShelf('Top collections', 'Highest average, three or more films.', collections.filter(d => d.count >= 3).sort(byRating),
      10, seriesCard, `<a class="text-link" href="#collections">All ${collections.length} collections</a>`)}
    <section class="grid">${perfectPreview()}${favoritesPreview()}</section>
  </div>`;
  bindShelves();
  autoplay();
}

// A few unseen films (shown in Rankings with the toggle on), then a stacked card for the rest.
function upNext() {
  const all = link({unseen:1, sort:'low'}), shown = unseen.slice(0, 7);
  return `<article class="panel up-next">
    <div class="panel-header"><h2>Up next</h2><a class="text-link" href="${all}">See all ${unseen.length}</a></div>
    <p class="note">Films I haven't seen yet.</p>
    <div class="next-row">${shown.map(m => miniTile(m).replace('class="mini"', 'class="mini unseen"')).join('')}
      ${unseen.length > shown.length ? `<a class="mini more" href="${all}" aria-label="See all ${unseen.length} unseen films">
        <span class="mini-art"><span class="poster stack" aria-hidden="true">…</span></span><strong>+${unseen.length - shown.length} more</strong>
        <span class="mini-sub"><small>Show unseen</small></span></a>` : ''}</div>
  </article>`;
}

// A poster tile for the preview panels. `corner` is overlaid on the poster (a rank badge);
// `side` sits beside the year (a rating).
const miniTile = (m, corner = '', side = '') => `<button class="mini" data-film="${m.id}">
  <span class="mini-art">${movieImage(m)}${corner}</span><strong>${esc(m.title)}</strong>
  <span class="mini-sub"><small>${m.year}</small>${side}</span></button>`;

// A panel whose posters page four at a time, with arrows when there are more than fit.
// `auto` rails also page themselves (see autoplay).
function previewRail({kind, title, href, more, note, films, empty, tile = m => miniTile(m), auto = true}) {
  const paged = films.length > 4;
  return `<article class="panel preview ${kind}-preview">
    <div class="panel-header"><h2>${title}</h2><a class="text-link" href="${href}">${more ?? `See all ${films.length}`}</a>
      ${paged ? `<div class="pair">${control('chevron-left','Previous page','data-scroll="-1"')}
      ${control('chevron-right','Next page','data-scroll="1"')}</div>` : ''}</div>
    <p class="note">${note}</p>
    <div class="posters preview-row"${paged && auto ? ' data-auto' : ''}>${films.map(tile).join('') || `<p class="note">${empty}</p>`}</div>
  </article>`;
}

const titleStar = step => `<svg class="title-star s${step}" viewBox="0 0 24 24" aria-hidden="true"><path d="${starPath}"/></svg>`;

// Top and Bottom 10 as poster rails: rank on the poster, rating beside the year. No autoplay.
function rankPreview(bottom) {
  const films = (bottom ? [...movies].sort((a,b) => a.rating - b.rating) : ranked).slice(0, 10);
  return previewRail({kind: bottom ? 'bottom' : 'top', title: `${titleStar(bottom ? 1 : 10)}${bottom ? 'Bottom' : 'Top'} 10`,
    href: link({sort: bottom ? 'low' : 'high'}), more: 'All rankings', auto: false, films,
    note: bottom ? "The ones I'd skip." : 'My highest rated movies.', empty: 'No movies yet.',
    tile: m => miniTile(m, `<span class="mini-rank">${bottom ? m.lowRank : m.rank}</span>`, ratingInline(m.rating))});
}

const perfectPreview = () => previewRail({kind: 'perfect', title: `${laurel('left')}Perfect Movies${laurel('right')}`, href: '#perfect',
  note: 'Movies I find no fault in.', films: ranked.filter(m => m.rating === 10), empty: 'No perfect 10s yet.'});

// Favorites in a fresh random order each visit.
const favoritesPreview = () => previewRail({kind: 'favorites', title: `${heart('title-heart')}Favorites`, href: '#favorites',
  note: 'Good or bad, these movies rule.', empty: 'No favorites yet.',
  films: movies.filter(m => m.favorite).map(m => [Math.random(), m]).sort((a,b) => a[0] - b[0]).map(([, m]) => m)});

// Slides each auto rail along by one poster every few seconds: one comes in as one goes out.
// At the end, the poster that has scrolled off the left moves to the back, so the rail loops
// without rewinding. Hovering or focusing a rail pauses it; reduced motion turns it off.
let autoTimer;
function autoplay() {
  clearInterval(autoTimer);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  autoTimer = setInterval(() => {
    for (const rail of document.querySelectorAll('[data-auto]')) {
      if (rail.closest('.preview').matches(':hover, :focus-within')) continue;
      const step = rail.children[1].offsetLeft - rail.children[0].offsetLeft;
      if (rail.scrollWidth - rail.clientWidth - rail.scrollLeft < step - 2) {
        // Keep the view still while moving the poster: measure a visible one before and after.
        const anchor = rail.lastElementChild, x = anchor.offsetLeft - rail.scrollLeft;
        rail.append(rail.firstElementChild);
        rail.scrollLeft = anchor.offsetLeft - x;
      }
      rail.scrollBy({left: step, behavior: 'smooth'});
    }
  }, 3000);
}

function bindShelves() {
  document.querySelectorAll('.shelf, .preview').forEach(section => {
    if (!section.querySelector('[data-scroll]')) return;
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
  return `<a class="series" href="${link({collection:d.label, unseen:1})}">
    <span class="fan n${fan.length}">${order.map((i, k) => `<span class="leaf p${k}">${movieImage(fan[i])}</span>`).join('')}</span>
    <span class="series-head"><span><strong>${esc(d.label)}</strong><small>${d.count} movies${d.rest.length ? ` · ${d.rest.length} unseen` : ''}</small></span>${rating(d.rating)}</span>
    <span class="strip" aria-hidden="true" style="gap:${d.count > 60 ? 0 : d.count > 25 ? 1 : 2}px">${d.films.map(m => `<i class="s${ratingStep(m.rating)}"></i>`).join('')}</span>
    <span class="extremes"><span><small>Peak</small><span>${esc(peak.title)}</span>${ratingInline(peak.rating)}</span>
      <span><small>Low</small><span>${esc(low.title)}</span>${ratingInline(low.rating)}</span></span>
  </a>`;
}

// A collection I've started but not finished: seen films first, then the unseen ones greyed
// out. The strip shows one slice per film, with unseen slices empty.
function unfinishedCard(d) {
  const fan = [...d.films, ...d.rest].slice(0, 3);
  const order = fan.length === 3 ? [1, 0, 2] : [0, 1];
  const best = d.films[0], next = d.rest[0];
  return `<a class="series unfinished" href="${link({collection:d.label, unseen:1})}">
    <span class="fan n${fan.length}">${order.map((i, k) => `<span class="leaf p${k}${fan[i].unseen ? ' unseen' : ''}">${movieImage(fan[i])}</span>`).join('')}</span>
    <span class="series-head"><span><strong>${esc(d.label)}</strong><small>${d.count} of ${d.total} seen</small></span>${rating(d.rating)}</span>
    <span class="strip" aria-hidden="true" style="gap:2px">${d.films.map(m => `<i class="s${ratingStep(m.rating)}"></i>`).join('')}${d.rest.map(() => '<i class="empty"></i>').join('')}</span>
    <span class="extremes"><span><small>Best</small><span>${esc(best.title)}</span>${ratingInline(best.rating)}</span>
      <span><small>Next</small><span>${esc(next.title)}</span>${unratedInline()}</span></span>
  </a>`;
}

function seriesShelf(title, note, list, limit = 10, card = seriesCard, more = '') {
  if (!list.length) return '';
  return `<section class="shelf series-shelf">
    <div class="section-head"><div><h2>${title}</h2><p>${note}</p></div>${more}
      <div class="pair">${control('chevron-left',`Previous: ${title}`,'data-scroll="-1"')}
      ${control('chevron-right',`Next: ${title}`,'data-scroll="1"')}</div></div>
    <div class="posters series-rail">${list.slice(0, limit).map(card).join('')}</div>
  </section>`;
}

function collectionsPage() {
  const listed = listedCollections();
  // Ratings come from seen films only, so the usual rows need two or more of them.
  const all = listed.filter(d => d.count >= 2);
  const of = kind => all.filter(d => kindOf(d.label) === kind);
  const series = of('series').filter(d => d.count >= 3);
  const best = byRating;
  const spread = d => d.films[0].rating - d.films.at(-1).rating;
  const unfinished = unfinishedCollections(listed);
  const byName = [...listed].sort((a,b) => a.label.localeCompare(b.label));
  shownPosters = new Set();
  main.innerHTML = `<div class="wrap page">${pageTitle('Collections',
      `${listed.length} studios, universes and series with two or more films. Select one to see every film in it.`)}
    ${seriesShelf('Franchises & universes', 'Big shared worlds that span several series, best first.', of('universe').sort(best), Infinity)}
    ${seriesShelf('Best series', 'Highest average, three or more films.', [...series].sort(best))}
    ${seriesShelf('Studios & labels', 'House styles and brand lines, best first.', of('label').sort(best), Infinity)}
    ${seriesShelf('All over the map', 'The biggest gap between the best and worst film.', all.filter(d => d.count >= 3).sort((a,b) => spread(b)-spread(a)))}
    ${seriesShelf('Ones to skip', 'Lowest average, three or more films.', [...series].sort((a,b) => a.rating-b.rating))}
    ${seriesShelf('Unfinished collections', 'Three or more films, fewer than three seen. Closest to done first.', unfinished, Infinity, unfinishedCard)}
    <details class="panel all-groups"><summary><h2>All collections</h2><span>${listed.length} · A–Z</span></summary>
      <input type="search" id="group-search" aria-label="Search collections" placeholder="Search collections…">
      <div id="groups"></div></details></div>`;
  const render = query => {
    $('#groups').innerHTML = byName.filter(d => normalize(d.label).includes(normalize(query))).map(d =>
      `<a class="measure" href="${link({collection:d.label, unseen:1})}"><span>${esc(d.label)} <small>(${d.count}${d.rest.length ? ` + ${d.rest.length} unseen` : ''}) · ${{label:'Studio', universe:'Universe', series:'Series'}[kindOf(d.label)]}</small></span>
      <span class="track"><b style="width:${d.rating*10}%"></b></span><b>${ratingInline(d.rating)}</b></a>`).join('') || '<p>No matches.</p>';
  };
  render('');
  $('#group-search').oninput = e => render(e.target.value);
  bindShelves();
}

function fieldOptions(field, selected, pool) {
  const values = once(pool.flatMap(m => m[field])).sort((a,b) => String(a).localeCompare(String(b),'en',{numeric:true}));
  return select(field, [['', 'All ' + ({genre:'genres',director:'directors',collection:'collections',decade:'decades',band:'ratings',format:'formats'})[field]],
    ...values.map(v => [v,field==='band'?v + ' ★':v])], selected, names[field]);
}

function rankings(params) {
  const fields = ['genre','director','collection','decade','band','format'];
  const filters = [...params].filter(([k]) => Object.hasOwn(names,k));
  // Unseen films only appear with the toggle on (collection links turn it on).
  const showUnseen = params.get('unseen') === '1';
  const pool = showUnseen ? everyone : movies;
  let list = pool.filter(m => filters.every(([key,value]) => [m[key]].flat().includes(value)));
  const sort = params.get('sort') || 'high';
  // Unseen films count as the lowest rating. Among themselves they keep the list's order,
  // which runs from most to least likely to be watched next.
  const sorts = {low:(a,b)=>sortValue(a)-sortValue(b),
    title:(a,b)=>a.title.localeCompare(b.title), newest:(a,b)=>b.year-a.year, oldest:(a,b)=>a.year-b.year};
  list.sort(Object.hasOwn(sorts,sort) ? sorts[sort] : (a,b)=>sortValue(b)-sortValue(a));
  const extra = filters.filter(([k]) => !fields.includes(k));
  const unseenCount = list.filter(m => m.unseen).length, seenCount = list.length - unseenCount;
  main.innerHTML = `<div class="wrap page">${pageTitle('Movie rankings', `Browse the collection or select a movie for its full details.`)}
    <div class="filters">${fields.map(k => fieldOptions(k, params.get(k), pool)).join('')}
    <button class="toggle" data-unseen-toggle aria-pressed="${showUnseen}"><i aria-hidden="true"></i>Show unseen</button>
    ${select('sort',[['high','Highest rated'],['low','Lowest rated'],['newest','Newest first'],['oldest','Oldest first'],['title','Title A–Z']],sort,'Sort movies')}</div>
    <div class="results-info"><b>${seenCount} movie${seenCount===1?'':'s'}${showUnseen ? ` · ${unseenCount} unseen` : ''}</b>
      ${extra.map(([k,v]) => `<span>${names[k]}: ${esc(v)}</span>`).join('')}
      ${filters.length?'<a class="text-link" href="#rankings">Clear filters ×</a>':''}</div>
    <div class="panel results"><div class="result head"><span>Rank</span><span>Movie</span><span>Director</span><span>Genre</span><span>Collections</span><span>Rating</span></div>
    <div id="rows"></div></div><div id="more"></div></div>`;
  let shown = 0;
  function more() {
    $('#rows').insertAdjacentHTML('beforeend', list.slice(shown,shown+40).map(m =>
      // The title button's hit area covers the whole row, so the Perfect Movie link can sit beside it.
      `<div class="result${m.unseen ? ' unseen' : ''}"><span>${m.unseen ? '–' : m.rank}</span>
      <span>${movieImage(m)}<span class="title-stack"><span class="title-line"><button class="open" data-film="${m.id}"><strong>${esc(m.title)}<small>${m.year}</small></strong></button>${m.favorite ? favTag() : ''}</span>${m.rating === 10 ? perfectTag() : ''}</span></span>
      <span>${esc(m.director)}</span><span>${esc(m.genre)}</span><span class="pills">${pills(m.collection)}</span>
      <b>${score(m)}</b></div>`).join(''));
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
    <div class="rank">${m.unseen ? 'Not seen yet' : `Rank #${m.rank}`}${m.rating === 10 ? perfectTag() : ''}${m.favorite ? favTag(true) : ''}</div>
    <h2 id="dialog-title">${esc(m.title)}</h2>
    <p>${m.year} · ${m.format}</p>
    <div class="scores"><b>${score(m)}<small>${m.unseen ? 'Unrated' : '/ 10'}</small></b></div>
    <dl>${['director','lead','genre','studio','collection'].filter(k => m[k]?.length).map(k =>
      // Collection links (and every link from an unseen film) include unseen films.
      `<dt>${names[k]}${m[k].length > 1 && Array.isArray(m[k]) ? 's' : ''}</dt><dd>${[m[k]].flat().map(v =>
        `<a href="${link({[k]:v, ...(m.unseen || k === 'collection' ? {unseen:1} : {})})}">${esc(v)}</a>`).join(', ')}</dd>`).join('')}</dl>
    </div></div>`, 'detail');
}

function search() {
  openDialog(`<h2 id="dialog-title">Search movies</h2>
    <input type="search" id="query" placeholder="Title, director, lead, collection or year" aria-label="Search movies" autocomplete="off">
    <div id="matches"></div>`, 'finder');
  function find() {
    const query = normalize($('#query').value);
    // Seen films first, then unseen ones, with title matches ahead of other matches.
    const matches = (query ? [...ranked, ...unseen] : ranked).filter(m => m.search.includes(query));
    matches.sort((a,b) => Number(normalize(b.title).includes(query))-Number(normalize(a.title).includes(query)));
    $('#matches').innerHTML = `<p>${query?`${matches.length} matches`:'Top rated'}</p>` +
      matches.slice(0,query?100:6).map(m => `<button data-film="${m.id}"${m.unseen ? ' class="unseen"' : ''}>${movieImage(m)}
        <span>${esc(m.title)}<small>${m.year} · ${esc(m.director)}${m.unseen ? ' · Not seen yet' : ''}</small></span><b>${score(m)}</b></button>`).join('');
  }
  $('#query').focus();
  $('#query').oninput = find;
  $('#query').onkeydown = e => { if (e.key==='Enter') $('#matches button')?.click(); };
  find();
}

function route() {
  dialog.close();
  clearInterval(autoTimer);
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
  window.addEventListener('resize', () => document.querySelectorAll('.shelf, .preview').forEach(s => s.querySelector('[data-scroll]') && updateShelf(s)));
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
    if (d.film) details(everyone[d.film]);
    if ('unseenToggle' in d) {
      const params = new URLSearchParams(location.hash.split('?')[1]);
      if (params.get('unseen') === '1') params.delete('unseen'); else params.set('unseen', '1');
      location.hash = link(params);
    }
    if ('expand' in d) openChart();
    if (d.slide) {
      slide = (slide + Number(d.slide) + heroSlides.length) % heroSlides.length;
      $('.hero').outerHTML = hero();
      $(`[data-slide="${d.slide}"]`).focus({preventScroll:true});
    }
    if (d.scroll) {
      const rail = target.closest('.shelf, .preview').querySelector('.posters');
      rail.scrollBy({left:Number(d.scroll)*rail.clientWidth,
        behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    }
    if (d.pct) {
      percent = d.pct === '1';
      document.querySelectorAll('.chart').forEach(c => {c.outerHTML = chart();});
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
