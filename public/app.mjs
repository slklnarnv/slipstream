import { choices, gpx, matches, pick } from './ride.mjs'
import { openArrival } from './arrival.mjs'
const hosted = document.documentElement.dataset.hosted === 'true'
const $ = (id) => document.getElementById(id)
const icon = (name) => '<i data-lucide="' + name + '"></i>'
const icons = () => lucide.createIcons()
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const map = L.map('map', {
  zoomControl: false,
  attributionControl: true,
  zoomSnap: 0.1,
  scrollWheelZoom: false,
}).setView([52.23, 5], 10)
map.attributionControl.setPrefix(false)
const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
}).addTo(map)
let fitAfterTileError = false, failedTile = false
tiles.on('tileerror', () => {
  failedTile = true
  if (!$('mapAlert').hidden) return
  $('mapAlert').hidden = false
  if (fitAfterTileError && ride && !cursor) {
    fitAfterTileError = false
    fit()
  }
})
tiles.on('load', () => {
  if (!failedTile) $('mapAlert').hidden = true
  fitAfterTileError = false
})
tiles.on('loading', () => {
  failedTile = false
})
const layers = L.layerGroup().addTo(map)
let ride,
  slots = [],
  townSlots = [],
  selected,
  day,
  trace = [],
  timer
const time = (t) =>
  new Date(Math.round(t / 60000) * 60000).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: ride.weather[0].timezone,
  })
const date = (t) =>
  new Date(Math.round(t / 60000) * 60000).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: ride.weather[0].timezone,
  })
const km = (n) => n.toFixed(1) + ' km'
const wind = (n) => Math.round(Math.abs(n)) + ' km/h'
const pace = () => +$('pace').value
const minutes = (t) => Math.round(t / 60000)
const duration = (t) => Math.floor(minutes(t) / 60) + 'h ' + (minutes(t) % 60) + 'm'
function toast(text) {
  $('toast').textContent = text
  clearTimeout(timer)
  timer = setTimeout(() => ($('toast').textContent = ''), 3200)
}
function modal(title, html) {
  $('title').textContent = title
  $('content').innerHTML = html
  icons()
  $('modal').showModal()
}
$('close').onclick = () => $('modal').close()
$('modal').onclick = (e) => {
  if (e.target === $('modal') && !e.target.closest('#content')) {
    const r = $('modal').getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      $('modal').close()
  }
}
function fit() {
  if (ride)
    map.fitBounds(ride.points, {
      paddingTopLeft: [52, $('mapAlert').hidden ? 92 : 132],
      paddingBottomRight: [55, 73],
      animate: false,
    })
}
$('plus').onclick = () => map.zoomIn()
$('minus').onclick = () => map.zoomOut()
$('fit').onclick = fit
new ResizeObserver(() => {
  map.invalidateSize()
  fit()
  const el = document.querySelector('.bar.selected')
  if (el)
    el.parentNode.scrollLeft = el.offsetLeft - el.parentNode.offsetLeft - el.parentNode.clientWidth / 2
}).observe($('map'))
function marker(pt, html, cls = '', options = {}) {
  return L.marker(pt, {
    icon: L.divIcon({ className: cls, iconSize: [0, 0], iconAnchor: [0, 0], html }),
    ...options,
  }).addTo(layers)
}
let cursor, playback
function stopPreview() {
  clearInterval(playback)
  playback = null
  cursor?.remove()
  cursor = null
  $('replay').hidden = true
  $('preview').hidden = !ride
  $('map').classList.remove('previewing')
}
function paintCheckpoint() {
  const j = +$('progress').value,
    p = selected.parts[j]
  if (cursor) cursor.setLatLng(ride.samples[j])
  else
    cursor = L.marker(ride.samples[j], {
      zIndexOffset: 3000,
      interactive: false,
      icon: L.divIcon({ className: 'rider', iconSize: [22, 22] }),
    }).addTo(map)
  $('spot').innerHTML =
    '<strong>' +
    time(p.when) +
    ' &nbsp;·&nbsp; ' +
    km((ride.distance * j) / 12) +
    '</strong><br><span>' +
    p.rain +
    '% rain &nbsp;·&nbsp; ' +
    wind(p.head) +
    (p.head >= 0 ? ' head' : ' tail') +
    ' &nbsp;·&nbsp; ' +
    Math.round(p.temp) +
    '°C</span>'
}
function togglePlay() {
  if (playback) {
    clearInterval(playback)
    playback = null
  } else {
    if (+$('progress').value === 12) $('progress').value = 0
    paintCheckpoint()
    playback = setInterval(() => {
      $('progress').value = +$('progress').value + 1
      paintCheckpoint()
      if (+$('progress').value === 12) togglePlay()
    }, 850)
  }
  $('play').innerHTML = icon(playback ? 'pause' : 'play')
  $('play').ariaLabel = playback ? 'Pause preview' : 'Play preview'
  icons()
}
$('preview').onclick = () => {
  const keyboard = $('preview').matches(':focus-visible')
  $('progress').value = 0
  $('preview').hidden = true
  $('replay').hidden = false
  $('map').classList.add('previewing')
  map.closePopup()
  map.fitBounds(ride.points, {
    paddingTopLeft: [55, $('mapAlert').hidden ? 82 : 132],
    paddingBottomRight: [55, 122],
    animate: false,
  })
  togglePlay()
  if (keyboard) $('play').focus({ preventScroll: true })
}
$('dismiss').onclick = () => {
  const keyboard = $('dismiss').matches(':focus-visible')
  stopPreview()
  fit()
  if (keyboard) $('preview').focus({ preventScroll: true })
}
$('play').onclick = togglePlay
$('progress').oninput = () => {
  if (playback) togglePlay()
  paintCheckpoint()
}
function draw() {
  if (cursor) fit()
  stopPreview()
  layers.clearLayers()
  const { points, samples, a, b } = ride
  L.polyline(points, { color: '#fff', weight: 10, opacity: 0.98 }).addTo(layers)
  let left = 0
  for (let j = 1; j < samples.length; j++) {
    const right = ride.indices[j]
    const part = selected.parts[j - 1]
    const color = part.head > 5 ? '#ec691e' : part.head < -5 ? '#00a887' : '#254fed'
    L.polyline(points.slice(left, right + 1), { weight: 6, color, opacity: 1 })
      .bindTooltip(detail(j - 1))
      .addTo(layers)
    left = right
  }
  for (const j of [3, 6, 9]) {
    const part = selected.parts[j]
    L.circleMarker(samples[j], {
      radius: 5,
      color: 'white',
      weight: 2,
      fillOpacity: 1,
      fillColor: '#16233b',
    }).addTo(layers)
    marker(
      samples[j],
      '<div class="flag"><svg viewBox="0 0 20 20" style="transform:rotate(' +
        (part.from + 180) +
        'deg)"><path d="M10 1 18 18 10 14 2 18Z" fill="currentColor"/></svg>' +
        wind(part.wind) +
        '</div>',
    ).bindPopup(detail(j))
  }
  const westbound=points[0][1]>points.at(-1)[1]
  marker(points[0], '<div class="pin'+(westbound?' inward':'')+'"><b>A</b><span>' + esc(a.name) + '</span></div>', '', {
    zIndexOffset: 1000,
  }).bindPopup(detail(0))
  marker(points.at(-1), '<div class="pin end'+(westbound?'':' inward')+'"><b>B</b><span>' + esc(b.name) + '</span></div>', '', {
    zIndexOffset: 1000,
  }).bindPopup(detail(12))
  $('summary').innerHTML = [
    ['route', km(ride.distance)],
    ['clock-3', duration(selected.end - selected.start)],
    ['mountain', Number.isFinite(ride.ascent) ? Math.round(ride.ascent) + ' m' : '—'],
  ]
    .map(([i, v]) => '<span class="data">' + icon(i) + v + '</span>')
    .join('')
}
function detail(j) {
  const p = selected.parts[j]
  return (
    '<b>' +
    km((ride.distance * j) / 12) +
    ' · ' +
    time(p.when) +
    '</b><br>' +
    Math.round(p.temp) +
    '°C · ' +
    p.rain +
    '% rain<br>' +
    wind(p.head) +
    (p.head >= 0 ? ' headwind' : ' tailwind') +
    ' · ' +
    wind(p.gust) +
    ' gusts'
  )
}
const scene = `<svg class="scene" viewBox="0 0 350 145" aria-hidden="true">
<circle cx="286" cy="51" r="32" fill="#ffcc52"/>
<path d="M184 72 231 34 244 46 268 26 300 60 350 30V145H121Z" fill="#adcaff"/>
<path d="m219 45 12-11 13 12-12-4-5 6-1-6zm28-1 21-18 16 17-16-8-2 7-5-4z" fill="#fff"/>
<path d="M45 145 223 73 242 80 272 66 306 74 350 51V145Z" fill="#749bf8"/>
<path d="M0 145 350 85V145Z" fill="#416cde"/><path d="M74 145 350 101V145Z" fill="#1b43bc"/>
<path d="m184 143 40-7m25-4 44-7m18-3 40-6" stroke="#a8c0ff" stroke-width="2"/>
<g transform="translate(256 85) rotate(-10)" stroke="#12294c" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round">
<circle cx="-28" cy="25" r="19"/><circle cx="30" cy="25" r="19"/>
<path d="M-28 25-9 3 2 25H-28M-9 3H20L2 25M30 25 17-4H28q6 4-1 8M-10 5-14-4h-5" stroke="#fff" stroke-width="2.8"/>
<path d="M-12-6 7 5 0 24M-12-6-17 9-5 20" stroke-width="6"/>
<path d="M-12-8Q-10-20 6-23" stroke="#153eb4" stroke-width="13"/>
<path d="M5-21 11-8 23-5" stroke-width="5"/><circle cx="16" cy="-27" r="6" fill="#142943"/>
<path d="M8-29q4-11 16-1Z" fill="#fff" stroke="#fff"/><path d="M-14-14-6-8" stroke="#ffcd44" stroke-width="5"/>
</g></svg>`
const limits = () => ({
  rain: +$('rain').value, gust: +$('gust').value || Infinity, daylight: !!$('light').value,
})
function arrival(guided=false){
  if(!ride||busy)return
  stopPreview()
  openArrival({data:ride,day,now:ride.sample?ride.at:Date.now(),recorded:ride.sample,title:ride.a.name+' → '+ride.b.name,pace:pace(),limits:limits()})
  if(guided){
    const guide=document.createElement('div')
    guide.className='abGuide'
    guide.setAttribute('role','note')
    guide.innerHTML='<b>Try it in 3 steps</b><span>1. Set peak rain to 80%.</span><span>2. Set slower pace to 16 km/h.</span><span>3. Inspect 11:00 or set gusts to 40 km/h.</span>'
    document.querySelector('dialog.arrivalBoard[open] .abFields')?.after(guide)
  }
}
$('arrive').onclick=()=>arrival()
$('demoStart').onclick=async()=>{
  if(await load(true,true)) arrival(true)
}
function chooseDay() {
  const rows = slots.filter(r => r.date === day)
  return pick(rows, limits()) || rows.find(r => r.start === selected?.start) || rows[0] // preview only if nothing qualifies
}
for (const id of ['rain','gust','light']) $(id).onchange = () => recalc()
function render(scroll = false) {
  const rows = slots.filter((s) => s.date === day)
  const top = pick(rows, limits()),
    outside = !matches(selected, limits()),
    s = selected,
    isBest = s === top
  const dates = [...new Set(slots.map((v) => v.date))]
  const region = ride.weather[0].timezone
  const starts = new Set(rows.map(r => r.start))
  const town = pick(townSlots.filter(r => starts.has(r.start)), limits())
  const actual = town && rows.find(r => r.start === town.start)
  const comparison = '<div id="baseline"><b>Town ' + (town ? time(town.start) : 'no match') +
    ' · Route ' + (top ? time(top.start) : 'no match') + '</b>' +
    (town ? '<br>At ' + time(town.start) + ', peak rain is ' + town.rain + '% in town and ' +
      actual.rain + '% along the route.' : ' No town-only hour meets your limits.') +
    (town && town.start !== top?.start ? '<button id="inspectTown">Inspect ' + time(town.start) + '</button>' : '') +
    '</div>'

  const stats = [
    ['wind', wind(s.head), s.head >= 0 ? 'Avg. headwind' : 'Avg. tailwind'],
    ['cloud-rain', s.rain + '%', 'Peak rain chance'],
    ['thermometer', Math.round(s.temp) + '°C', 'Avg. temperature'],
    ['wind-arrow-down', s.gust.toFixed(1) + ' km/h', 'Peak gusts'],
  ]
  const warn = [
    s.dark ? 'Some checkpoints match dark hours' : '',
    s.rain >= 60 ? 'Peak checkpoint rain chance ' + s.rain + '%' : '',
    s.gust >= 40 ? 'Strong gusts forecast' : '',
  ].filter(Boolean)
  const worst = s.parts.reduce((a, b) => (b.cost > a.cost ? b : a))
  const index = s.parts.indexOf(worst)
  const risk = warn.length
    ? warn.join('. ') + '.'
    : s.head > 2
      ? 'Expect a headwind of ' + wind(s.head) + ' on average.'
      : 'Lowest weather penalty within your limits.'
  const delta = top ? Math.round(top.score) - Math.round(s.score) : 0
  const benefit = !top ? '' :
    s.dark && !top.dark
      ? 'All checkpoints match daylight hours.'
      : s.temp - top.temp > 3
        ? 'Average ' + Math.round(s.temp - top.temp) + '°C cooler.'
        : top.temp - s.temp > 3 && s.temp < 9
          ? 'Average ' + Math.round(top.temp - s.temp) + '°C warmer.'
          : s.gust - top.gust >= 4
            ? 'Peak gusts drop to ' + top.gust.toFixed(1) + ' km/h.'
            : s.rain - top.rain >= 10
              ? 'Peak rain chance drops to ' + top.rain + '%.'
              : ''
  const reason = outside
    ? 'Outside limits · ' + [
      s.rain > limits().rain && 'rain ' + s.rain + '%',
      s.gust > limits().gust && 'gusts ' + s.gust.toFixed(1) + ' km/h',
      s.dark && limits().daylight && 'dark checkpoints',
    ].filter(Boolean).join(', ') + '. ' + (warn.length ? risk : '')
    : isBest
    ? risk +
      ' Toughest point at ' +
      km((ride.distance * index) / 12) +
      ' around ' +
      time(worst.when) +
      '.'
    : (delta
        ? 'Leave at ' + time(top.start) + ' for +' + delta + ' points. '
        : 'Similar score to ' + time(top.start) + '. ') +
      ([benefit, warn.length ? 'At ' + time(s.start) + ' · ' + warn.join('. ') + '.' : '']
        .filter(Boolean)
        .join(' ') || 'Peak gusts of ' + s.gust.toFixed(1) + ' km/h.')
  $('result').innerHTML =
    '<div class="rec">' +
    scene +
    '<div class="badge">' +
    icon(isBest ? 'sparkles' : 'clock') +
    (isBest ? (warn.length ? 'Top score · Caution' : 'Top match') : 'Inspecting hour') +
    '</div><div class="time">' +
    time(s.start) +
    '</div><div class="arrival">' +
    date(s.start) +
    ' · Arrive ' +
    time(s.end) +
    (date(s.start) !== date(s.end) ? ' +1' : '') +
    '</div>' +
    (isBest || !top ? '' : '<button class="jump" id="jump">Top · ' + time(top.start) + '</button>') +
    '</div><div class="metrics">' +
    stats
      .map(
        ([i, v, l]) =>
          '<div class="stat">' +
          icon(i) +
          '<div><strong>' +
          v +
          '</strong><small>' +
          l +
          '</small></div></div>',
      )
      .join('') +
    '</div><p class="why">' +
    reason +
    '</p>' + comparison + '<div class="actions"><button id="save">' +
    icon('bookmark') +
    'Save ride</button><button id="gpx">' +
    icon('download') +
    'Export GPX</button></div>'
  if ($('jump'))
    $('jump').onclick = () => {
      const keyboard = $('jump').matches(':focus-visible')
      selected = top
      render(true)
      if (keyboard) document.querySelector('.bar.selected').focus()
    }
  if ($('inspectTown')) $('inspectTown').onclick = () => {
    selected = actual
    render(true)
    document.querySelector('.bar.selected')?.focus({preventScroll:true})
  }
  $('save').onclick = save
  $('gpx').onclick = download
  savedState()
  $('timeline').innerHTML =
    (top ? '' : '<div role="status" class="limitNote">No match on this date. Loosen a limit or change dates. Hours are for inspection only.</div>') +
    '<div class="row"><h2>Departure window</h2><select aria-label="Ride date" class="date" id="date">' +
    dates
      .map(
        (d) =>
          '<option value="' +
          d +
          '" ' +
          (d === day ? 'selected' : '') +
          '>' +
          date(slots.find((v) => v.date === d).start) +
          '</option>',
      )
      .join('') +
    '</select></div><div class="quick"><b>' +
    time(s.start) +
    (isBest ? ' · Top match' : outside ? ' · Outside limits' : ' · Selected') +
    '</b><span>' +
    s.rain +
    '% rain · ' +
    Math.round(s.temp) +
    '°C · ' +
    s.gust.toFixed(1) + ' km/h' +
    ' gusts</span></div><div class="bars">' +
    rows
      .map(
        (r, i) =>
          '<button aria-label="' +
          time(r.start) +
          (r === top ? ' · Top match' : matches(r,limits()) ? '' : ' · Outside limits') +
          ' · ' +
          Math.round(r.score) +
          ' out of 100" class="bar ' +
          (r === s ? 'selected ' : '') +
          (r === top ? 'best' : matches(r,limits()) ? '' : 'excluded') +
          '" aria-pressed="' +
          (r === s) +
          '" title="' +
          time(r.start) +
          ' · ' +
          Math.round(r.score) +
          '/100 · ' +
          r.rain +
          '% rain" data-i="' +
          i +
          '">' +
          icon(
            r.rain >= 60 ? 'cloud-rain' : !r.parts[0].day ? 'moon' : r.rain >= 30 ? 'cloud-sun' : 'sun',
          ) +
          '<span style="height:' +
          Math.max(5, r.score * 0.6) +
          'px"></span>' +
          (time(r.start).endsWith(':00') ? time(r.start).slice(0, 2) : time(r.start)) +
          '</button>',
      )
      .join('') +
    '</div><div class="row foot"><button class="text" id="formula">Ride score ' +
    Math.round(s.score) +
    '/100 ' +
    icon('info') +
    '</button><span>' +
    esc(region.replaceAll('_', ' ')) +
    ' · ' +
    time(s.start) +
    ' – ' +
    time(s.end) +
    '</span></div>'
  $('date').onchange = (e) => {
    const focused = document.activeElement === e.target
    day = e.target.value
    selected = chooseDay()
    render(true)
    if (focused) $('date').focus({ preventScroll: true })
  }
  const prev = $('timeline').dataset.scroll || 0
  document.querySelectorAll('.bar').forEach(
    (btn) =>
      (btn.onclick = () => {
        const keyboard = btn.matches(':focus-visible')
        selected = rows[+btn.dataset.i]
        render(keyboard)
        if (keyboard) document.querySelector('.bar.selected').focus({ preventScroll: true })
      }),
  )
  const bars = document.querySelector('.bars')
  bars.scrollLeft = scroll
    ? document.querySelector('.selected').offsetLeft - bars.offsetLeft - bars.clientWidth / 2
    : +prev
  $('timeline').dataset.scroll = bars.scrollLeft
  bars.onscroll = () => ($('timeline').dataset.scroll = bars.scrollLeft)
  $('formula').onclick = help
  draw()
  icons()
}
function recalc(reset = false) {
  $('speed').textContent = pace() + ' km/h'
  if (!ride) return
  ride.speed = pace()
  const now = ride.sample ? ride.at : Date.now()
  slots = choices(ride, pace(), now)
  townSlots = choices({...ride, weather:ride.weather.map(()=>ride.weather[0])}, pace(), now)
  $('arrive').disabled=!slots.length
  if (!slots.length) {
    $('error').textContent = 'No complete hours left. Refresh the forecast.'
    stopPreview()
    layers.clearLayers()
    ride = null
    for (const id of ['result', 'timeline', 'summary']) $(id).innerHTML = ''
    $('preview').hidden = true
    return
  }
  const dates = [...new Set(slots.map((s) => s.date))]
  const eligible = slots.filter(s => matches(s, limits()))
  const first = dates.find(d => eligible.filter(s => s.date === d).length >= 10) ||
    eligible[0]?.date || dates[0]
  if (reset || !dates.includes(day)) day = ride.sample && dates.includes('2027-01-01') ? '2027-01-01' : first
  selected = chooseDay()
  render(true)
}
$('pace').oninput = () => recalc()
function help() {
  modal(
    'How the ride score works',
    `<p>Town uses only the start location’s forecast over the same times and headings. Route uses each checkpoint’s local forecast. Both use the same complete starts and limits.</p><p>We sample 13 points along the cycling route. For each departure, your speed gives an arrival time at each point. We match the nearest forecast hour and project the wind onto your direction of travel.</p><h3>Higher bars mean better conditions</h3><p>The score starts at 100. We subtract 0.38 per rain probability point, 1.35 per km/h of headwind, 0.55 per km/h of gust above 24, 1.2 per degree outside 9–26°C and 38 for darkness. We combine the average penalty (80%) with the worst checkpoint (20%).</p><p>Green marks the highest score within your limits. Crossed-out hours exceed a limit. Peak rain is the largest single checkpoint probability. Daylight applies at sampled hours only. The first view favors a date with at least ten remaining choices. All times use the departure town’s time zone.</p><p>Map arrows show wind direction and speed. Segments show headwind or tailwind above 5 km/h. Blue includes light and crosswind. Click the route for details.</p><p>Planning estimate only. Check local warnings and road access before riding. Town centers are approximate, speed is constant and breaks are excluded.</p>`,
  )
}
$('help').onclick = help
function read() {
  try {
    return JSON.parse(localStorage.getItem('slip-rides') || '[]').filter(
      (r) =>
        r &&
        typeof r.from === 'string' &&
        typeof r.to === 'string' &&
        Number.isInteger(r.speed) &&
        r.speed >= 10 &&
        r.speed <= 40,
    )
  } catch {
    return []
  }
}
function identical(r) {
  return r.from === ride.from && r.to === ride.to && r.speed === pace()
}
function savedState() {
  const yes = read().some(identical)
  $('save').classList.toggle('active', yes)
  $('save').innerHTML = icon(yes ? 'bookmark-check' : 'bookmark') + (yes ? 'Saved' : 'Save ride')
}
function save() {
  const all = read(),
    yes = all.some(identical)
  const next = yes
    ? all.filter((x) => !identical(x))
    : [{ from: ride.from, to: ride.to, speed: pace() }, ...all]
  try {
    localStorage.setItem('slip-rides', JSON.stringify(next))
    savedState()
    icons()
    toast(yes ? 'Removed from saved rides' : 'Route and speed saved. Limits stay with this session.')
  } catch {
    toast('Storage unavailable')
  }
}
function routes(title, items) {
  modal(
    title,
    items.length
      ? items
          .map(
            (r, i) =>
              '<button class="entry" data-route="' +
              i +
              '"><span>' +
              esc(r.from) +
              ' → ' +
              esc(r.to) +
              '</span><small>' +
              r.speed +
              ' km/h</small></button>',
          )
          .join('')
      : '<p>Save a ride to revisit the route with a fresh forecast.</p>',
  )
  document.querySelectorAll('[data-route]').forEach(
    (b) =>
      (b.onclick = () => {
        const r = items[+b.dataset.route]
        $('modal').close()
        $('from').value = r.from
        $('to').value = r.to
        $('pace').value = r.speed
        load()
      }),
  )
}
$('examples').onclick = () =>
  routes(
    'Try a route',
    [
      ['Amsterdam', 'Utrecht', 22],
      ['Bengaluru', 'Devanahalli', 19],
      ['Kyoto', 'Osaka', 24],
      ['Copenhagen', 'Roskilde', 21],
      ['San Francisco', 'Sausalito', 17],
    ].map(([from, to, speed]) => ({ from, to, speed })),
  )
$('saved').onclick = () => routes('Saved rides', read())
$('runs').onclick = () =>
  modal(
    'Produck MCP activity',
    '<p>' +
      ($('status').textContent === 'Check run' ? 'Latest attempt failed. ' : '') +
      (ride?.sample ? 'The displayed example uses a recorded forecast. ' : '') +
      'Live requests go through the hosted router. Cached results are labeled separately.</p>' +
      ($('status').textContent === 'Check run' && !trace.length
        ? '<p>No router activity was reported for this attempt.</p>'
        : '') +
      trace
        .map(
          (t) =>
            '<div class="entry"><div><code>' +
            esc(t.name) +
            '</code> &nbsp;' +
            esc(t.label) +
            (t.route ? '<br><small>' + esc(t.route) + '</small>' : '') +
            '</div><small>' +
            (t.name === 'cache'
              ? 'Local cache'
              : (t.ok ? '✓ ' : 'Failed ') +
                (t.status || '') +
                '<br>' +
                (t.ms / 1000).toFixed(2) +
                's · ' +
                t.tries +
                '×') +
            '</small></div>',
        )
        .join('') +
      (ride
        ? '<p>Displayed ride · ' +
          esc(ride.a.name) +
          ', ' +
          esc(ride.a.country) +
          ' → ' +
          esc(ride.b.name) +
          ', ' +
          esc(ride.b.country) +
          '.<br>Forecast fetched ' +
          date(ride.at) +
          ' at ' +
          time(ride.at) +
          ' (' +
          esc(ride.weather[0].timezone) +
          ').</p><p>13 stops · GraphHopper / OpenStreetMap contributors · <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Weather and geocoding by Open-Meteo</a></p>'
        : ''),
  )
function download() {
  const url = URL.createObjectURL(new Blob([gpx(ride)], { type: 'application/gpx+xml' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'Slipstream-' + ride.a.name + '-' + ride.b.name + '.gpx'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
let busy = false,
  slow
async function load(sample=false, guided=false) {
  if (busy) return
  if (!sample && $('from').value.trim().toLowerCase() === $('to').value.trim().toLowerCase()) {
    $('error').textContent = 'Choose two different towns.' + (ride ? ' Previous route still shown.' : '')
    return
  }
  busy = true
  stopPreview()
  trace = []
  $('runs').disabled = true
  const hint = document.querySelector('#loading small')
  hint.textContent = 'Matching towns, roads and forecasts'
  slow = setTimeout(() => {
    hint.textContent = 'Still waiting for the router…'
  }, 11000)
  $('preview').hidden = true
  $('result').inert = true
  $('timeline').inert = true
  $('map').classList.add('fetching')
  let from = $('from').value.trim(),
    to = $('to').value.trim()
  $('error').textContent = ''
  $('loading').hidden = false
  $('speed').textContent = pace() + ' km/h'
  document.querySelectorAll('form button,form input,form select,#saved,#arrive').forEach((x) => (x.disabled = true))
  $('status').textContent = 'Connecting'
  $('runs').classList.remove('ok')
  try {
    const res = sample ? await fetch('/sample.json') : await fetch(hosted ? '/api/plan' : '/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to }),
      signal: AbortSignal.timeout(80000),
    })
    if(!res.headers.get('content-type')?.includes('application/json'))throw new Error('Planner unavailable. Please retry in a moment.')
    const data = await res.json()
    trace = data.trace || []
    if (!res.ok) throw new Error(data.error || 'Unable to plan this ride.')
    if (!choices(data, guided?22:pace(),sample?data.at:Date.now()).length) throw new Error('No complete forecast. Try a shorter ride.')
    if(sample){
      from=data.a.name; to=data.b.name
      $('from').value=from; $('to').value=to
    }
    if(guided){
      $('pace').value='22'; $('rain').value='100'; $('gust').value=''; $('light').value=''
    }
    ride = { ...data, from, to, sample }
    if(hosted){
      $('sourceNote').hidden=false
      $('sourceNote').textContent=sample?'Recorded ride · Edit the towns and press Plan route for a live forecast.':'Live forecast · '+data.a.name+' → '+data.b.name
    }
    $('status').textContent = sample ? 'Recorded' : 'Produck MCP'
    $('runs').classList.toggle('ok',!sample)
    recalc(true)
    fitAfterTileError = $('mapAlert').hidden
    fit()
    return true
  } catch (e) {
    $('error').textContent =
      (e.name === 'TimeoutError'
        ? 'Request timed out. Please try again.'
        : e.message === 'Failed to fetch'
          ? 'Cannot reach the planner. Please try again.'
          : e.message) + (ride ? ' Previous route still shown.' : '')
    $('status').textContent = 'Check run'
    if (ride) {
      $('from').value = ride.from
      $('to').value = ride.to
      $('pace').value = ride.speed
      $('speed').textContent = pace() + ' km/h'
      render()
    }
  } finally {
    busy = false
    clearTimeout(slow)
    $('runs').disabled = false
    $('result').inert = false
    $('timeline').inert = false
    $('map').classList.remove('fetching')
    $('loading').hidden = true
    document.querySelectorAll('form button,form input,form select,#saved').forEach((x) => (x.disabled = false))
    $('arrive').disabled=!ride
  }
}
$('planner').oninput = (e) => {
  if (['from','to'].includes(e.target.id) && ride)
    $('error').textContent = 'Showing ' + ride.a.name + ' → ' + ride.b.name + ' until you update.'
}
$('planner').onsubmit = (e) => {
  e.preventDefault()
  load()
}
$('swap').onclick = () => {
  const a = $('from')
  ;[a.value, $('to').value] = [$('to').value, a.value]
  $('planner').requestSubmit()
}
setInterval(() => {
  if (ride && !ride.sample && !busy && slots.some((r) => r.start < Date.now())) {
    if (selected.start < Date.now()) recalc()
    else {
      slots = slots.filter((r) => r.start >= Date.now())
      render()
    }
  }
}, 60000)
$('demoCard').hidden=!hosted
icons()
load(hosted)
