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
const rating = (value, digits=1) => `<i class="rating">${value.toFixed(digits)}${icon('star')}</i>`;
const share = n => (100 * n / movies.length).toFixed(1) + '%';
// Whole-point rating bands; a perfect 10 belongs to the top band.
const bandLabel = value => value >= 9 ? '9–10' : `${Math.floor(value)}–${Math.floor(value)}.9`;
const decade = year => Math.floor(year / 10) * 10;
const normalize = text => text.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
const names = { director:'Director', lead:'Lead', collection:'Collection', studio:'Studio', genre:'Genre',
  band:'Rating', decade:'Decade', format:'Format', era:'Era', year:'Year' };
// These studios are listed as collections alongside the workbook's franchises.
const studioCollections = ['DC','Disney','DreamWorks','Illumination','Laika','Lucasfilm','Marvel','MCU','Pixar'];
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
let movies, ranked, decades, bands, eras;
let slide = 0, percent = false;

function prepare(data) {
  movies = data.movies;
  const years = movies.map(m => m.year);
  const first = Math.min(...years), last = Math.max(...years);
  const timeline = [];
  for (let y = decade(first); y <= decade(last); y += 10) timeline.push(y);
  eras = ['Pre-1950', '1950s–60s', ...timeline.filter(y => y >= 1970).map(y => y + 's')];
  movies.forEach((m, id) => {
    m.id = id;
    m.decade = decade(m.year) + 's';
    m.era = m.year < 1950 ? eras[0] : m.year < 1970 ? eras[1] : m.decade;
    m.band = bandLabel(m.rating);
    m.format = m.animated ? 'Animated' : 'Live action';
    m.collection = once([m.franchise, studioCollections.includes(m.studio) && m.studio]);
    m.search = normalize([m.title, m.director, m.lead, ...m.collection, m.year].join(' '));
  });
  ranked = [...movies].sort((a, b) => b.rating - a.rating);
  ranked.forEach((m, i) => { m.rank = i && ranked[i-1].rating === m.rating ? ranked[i-1].rank : i+1; });
  decades = timeline.map(y => {
    const group = movies.filter(m => m.decade === y + 's');
    return {label: y + 's', count: group.length, rating: avg(group)};
  });
  const lowest = Math.min(9, Math.floor(ranked.at(-1).rating));
  bands = Array.from({length:10-lowest}, (_, i) => {
    const label = bandLabel(lowest + i);
    return {label, short:lowest+i === 9 ? '9+' : lowest+i, count:movies.filter(m => m.band === label).length};
  });
  $('#sync').textContent = `Justin’s Movies  ·  ${movies.length} movies  ·  ${first}–${last}` +
    (data.synced ? `  ·  Synced ${new Date(data.synced).toLocaleString(undefined, {dateStyle:'medium', timeStyle:'short'})}` : '');
}

function hero() {
  const stats = [
    ['film', movies.length, '', 'Movies watched', '#rankings'],
    ['star', avg(movies).toFixed(2), '/ 10', 'Average rating', '#rankings'],
    ['trophy', bands.at(-1).count, '', 'Rated 9 or higher', link({band:bands.at(-1).label})]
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
        const extra = time ? (d.count ? `Avg. rating: ${rating(d.rating,2)}` : 'No movies') : `${share(d.count)} of movies`;
        const bucket = time ? d.label : 'Rated ' + d.label;
        const spoken = time && d.count ? `Average rating: ${d.rating.toFixed(2)}` : extra;
        return `<a class="bin" href="${link({[key]:d.label})}" aria-label="${bucket}: ${d.count} movies. ${spoken}">
          <span class="bar" style="height:${100*d.count/top}%">${time ? '' : `<strong>${label(d.count)}</strong>`}</span>
          ${time && d.count ? `<b class="dot" style="top:${points[i][1]}%"></b>` : ''}
          <span class="axis">${time ? `<span>${String(d.label).slice(0,2)}</span>${String(d.label).slice(2)}` : `<i class="rating">${d.short}${icon('star')}</i>`}</span>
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
    ${data.map(d => `<a href="${link({[key]:d.label})}"><span>${time ? d.label : `<i class="rating">${d.label}${icon('star')}</i>`}</span><span>${d.count}</span>
      <span>${share(d.count)}</span>${time?`<span>${d.count ? rating(d.rating,2) : '—'}</span>`:''}</a>`).join('')}</div>`, 'wide');
}

function shelf(bottom) {
  const films = bottom ? [...movies].sort((a,b) => a.rating - b.rating) : ranked;
  return `<section class="shelf ${bottom?'low':''}">
    <div class="section-head"><h2>${bottom?'Bottom':'Top'} 10 movies</h2>
      <a class="text-link" href="${link({sort:bottom?'low':'high'})}">All rankings</a>
      <div class="pair">${control('chevron-left',`Previous ${bottom?'bottom':'top'} 10 movies`,'data-scroll="-1"')}
      ${control('chevron-right',`Next ${bottom?'bottom':'top'} 10 movies`,'data-scroll="1"')}</div>
    </div>
    <div class="posters">${films.slice(0,10).map((m,i) =>
      `<button class="tile" data-film="${m.id}">
        ${movieImage(m)}<span class="position">${i+1}</span>
        <strong>${esc(m.title)}</strong>
        <span class="tile-sub">${m.year} <b>${rating(m.rating)}</b></span>
      </button>`).join('')}</div>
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

function overview() {
  main.innerHTML = `${hero()}<div class="wrap dashboard">
    <section class="grid">${chart('decade')}${chart('band')}</section>
    ${shelf(false)}${shelf(true)}
  </div>`;
  document.querySelectorAll('.shelf').forEach(section => {
    section.querySelector('.posters').addEventListener('scroll', () => updateShelf(section));
    updateShelf(section);
  });
}

function pageTitle(title, intro) {
  return `<div class="page-title"><h1>${title}</h1><p>${intro}</p></div>`;
}

function eraPage() {
  main.innerHTML = `<div class="wrap page">${pageTitle('Movies by decade', 'The five highest-rated movies in each era, scored out of 10.')}
    <div class="grid">${eras.map(era => {
      const films = ranked.filter(m => m.era === era);
      if (!films.length) return '';
      return `<article class="panel era"><div class="panel-header"><h2>${era}</h2>
        <a class="text-link" href="${link({era})}">View all ${films.length}</a></div>
        ${films.slice(0,5).map(m => `<button class="era-film" data-film="${m.id}">${movieImage(m)}
          <span><strong>${esc(m.title)} <small>${m.year}</small></strong>
            <span class="track"><b style="width:${m.rating*10}%"></b></span></span>
          <b>${rating(m.rating)}</b></button>`).join('')}</article>`;
    }).join('')}</div></div>`;
}

function groupPage(field, count=3) {
  const plural = field + 's';
  const all = groups(field).filter(d => d.count >= count);
  const top = [...all].sort((a,b) => b.rating-a.rating);
  const low = [...all].sort((a,b) => a.rating-b.rating);
  function leaders(list, high) {
    return `<article class="panel leaders"><h2>${high?'Top':'Bottom'} ${Math.min(5,list.length)} ${plural}</h2>
      <p>${high?'Highest':'Lowest'}-rated movie shown below each ${field}.</p>
      ${list.slice(0,5).map((d,i) => {
        const best = high ? d.films[0] : d.films.find(m => m.rating === d.films.at(-1).rating);
        return `<a href="${link({[field]:d.label})}"><span class="ordinal">${i+1}</span>${movieImage(best)}
          <div><strong>${esc(d.label)} <small>· ${d.count} movies</small></strong>
          <span>${esc(best.title)} (${best.year}) · ${rating(best.rating)}</span></div>
          <b>${rating(d.rating,2)}<small>avg.</small></b></a>`;
      }).join('')}</article>`;
  }
  const title = names[field] + 's';
  main.innerHTML = `<div class="wrap page"><div class="panel-header group-title">
    ${pageTitle(title, `Ranked by average rating across ${all.length} ${plural}.`)}
    ${select('min', [1,2,3,4,5,10].map(n => [n, `Min. ${n} movie${n>1?'s':''}`]), count, 'Minimum number of movies')}</div>
    <div class="grid">${leaders(top,true)}${leaders(low,false)}</div>
    <section class="panel all-groups"><div class="panel-header"><h2>All ${plural}</h2>
    <input type="search" id="group-search" aria-label="Search ${plural}" placeholder="Search ${plural}…"></div>
    <div id="groups"></div></section></div>`;
  const render = query => {
    $('#groups').innerHTML = top.filter(d => normalize(d.label).includes(normalize(query))).map(d =>
      `<a class="measure" href="${link({[field]:d.label})}"><span>${esc(d.label)} <small>(${d.count})</small></span>
      <span class="track"><b style="width:${d.rating*10}%"></b></span><b>${rating(d.rating,2)}</b></a>`).join('') || '<p>No matches.</p>';
  };
  render('');
  $('#group-search').oninput = e => render(e.target.value);
}

function fieldOptions(field, selected) {
  const values = once(movies.flatMap(m => m[field])).sort((a,b) => String(a).localeCompare(String(b),'en',{numeric:true}));
  return select(field, [['', 'All ' + ({genre:'genres',collection:'collections',decade:'decades',band:'ratings',format:'formats'})[field]],
    ...values.map(v => [v,field==='band'?v + ' ★':v])], selected, names[field]);
}

function rankings(params) {
  const fields = ['genre','collection','decade','band','format'];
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
    <div class="panel results"><div class="result head"><span>Rank</span><span>Movie</span><span>Director</span><span>Genre</span><span>Rating</span></div>
    <div id="rows"></div></div><div id="more"></div></div>`;
  let shown = 0;
  function more() {
    $('#rows').insertAdjacentHTML('beforeend', list.slice(shown,shown+40).map(m =>
      `<button class="result" data-film="${m.id}"><span>${m.rank}</span>
      <span>${movieImage(m)}<strong>${esc(m.title)}<small>${m.year}</small></strong></span>
      <span>${esc(m.director)}</span><span>${esc(m.genre)}</span>
      <b>${rating(m.rating)}</b></button>`).join(''));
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
    <div class="rank">Rank #${m.rank}</div>
    <h2 id="dialog-title">${esc(m.title)}</h2>
    <p>${m.year} · ${m.format}</p>
    <div class="scores"><b>${rating(m.rating)}<small>/ 10</small></b></div>
    <dl>${['director','lead','genre','studio','collection'].filter(k => m[k].length).map(k =>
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
  else if (name === 'decades') eraPage();
  else if (name === 'collections') groupPage('collection');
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
    if (key === 'min') groupPage('collection', Number(value));
    else {
      const params = new URLSearchParams(location.hash.split('?')[1]);
      if (value) params.set(key,value); else params.delete(key);
      location.hash = link(params);
    }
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
