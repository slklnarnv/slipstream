import { pathToFileURL } from 'node:url'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { client, Issue } from './router.mjs'
const port = Number(process.env.PORT || 4173)
const key = process.env.PRODUCK_API_KEY?.trim()
const files = {
  '/': 'public/index.html',
  '/arrival.mjs': 'public/arrival.mjs',
  '/arrival.css': 'public/arrival.css',
  '/window.mjs': 'public/window.mjs',
  '/app.mjs': 'public/app.mjs',
  '/ride.mjs': 'public/ride.mjs',
  '/style.css': 'public/style.css',
  '/leaflet.js': 'node_modules/leaflet/dist/leaflet.js',
  '/leaflet.css': 'node_modules/leaflet/dist/leaflet.css',
  '/icons.js': 'node_modules/lucide/dist/umd/lucide.min.js',
  '/body.woff2': 'node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2',
  '/heading.woff2':
    'node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2',
}
const types = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.woff2': 'font/woff2',
}
const cache = new Map()
async function cached(k, ttl, fn, trace, label, route) {
  let hit = cache.get(k)
  if (hit && hit.until > Date.now()) {
    trace.push({ name: 'cache', label, route, at: hit.until - ttl, ok: true })
    return hit.v
  }
  let v = await fn()
  if (cache.size > 120) cache.delete(cache.keys().next().value)
  cache.set(k, { v, until: Date.now() + ttl })
  return v
}
const city = (s) =>
  typeof s === 'string' &&
  s.length <= 65 &&
  s.split(',')[0].trim().length >= 2 &&
  !/pk_live_|[\r\n]/i.test(s)
let ongoing = 0
export async function plan(body, trace) {
  if (!key) throw new Issue('Set PRODUCK_API_KEY on the server and restart.', 401)
  const { from, to } = body
  if (!city(from) || !city(to) || from.trim().toLowerCase() === to.trim().toLowerCase())
    throw new Issue('Choose two different towns.', 400)
  const api = client(key, trace)
  const [geo, route, forecast] = await cached(
    'discovery', 300000, () => api.discover(), trace, 'Provider route IDs · 5 min',
  )
  async function place(q) {
    const [name, ...rest] = q.split(',').map((x) => x.trim())
    const opts = await cached(
      'city' + name,
      86400000,
      () =>
        api.call(
          geo,
          { name, count: 10, language: 'en' },
          'Open-Meteo · ' + name,
          '(r.body.results||[]).map(({name,country,admin1,country_code,latitude,longitude})=>({name,country,admin1,country_code,latitude,longitude}))',
        ),
      trace,
      'Open-Meteo · ' + name,
      geo,
    )
    const match = opts.find((x) =>
      rest.every((s) =>
        (s.length === 2 ? [x.country_code] : [x.country, x.admin1]).some(
          (v) => v?.toLowerCase() === s.toLowerCase(),
        ),
      ),
    )
    if (!match) throw new Issue('Town not found. Try the local spelling or add a country code.', 422)
    return match
  }
  const places = await Promise.allSettled([place(from), place(to)])
  const bad = places.find((p) => p.status === 'rejected')
  if (bad) throw bad.reason
  const [a, b] = places.map((p) => p.value)
  const pts = [a, b].map((x) => x.latitude + ',' + x.longitude)
  if (pts[0] === pts[1]) throw new Issue('Both names resolve to the same town.', 422)
  const path = await cached(
    'route' + pts.join(';'),
    21600000,
    () =>
      api.call(
        route,
        { point: pts, profile: 'bike', points_encoded: true, instructions: false },
        'GraphHopper · cycling route',
        'r.body.paths?.[0]',
      ),
    trace,
    'GraphHopper · cycling route',
    route,
  )
  if (
    !Number.isFinite(path.distance) ||
    path.distance <= 0 ||
    path.distance > 300000 ||
    !path.points ||
    typeof path.points !== 'string'
  )
    throw new Issue('Try a ride shorter than 300 km.', 422)
  const points = decode(path.points, path.points_encoded_multiplier || 1e5)
  if (
    points.some(([lat, lng]) => !Number.isFinite(lat + lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
  )
    throw new Issue('Invalid route geometry', 502)
  const { samples, indices } = split(points, 12)
  const query = {
    latitude: samples.map((p) => p[0]).join(','),
    longitude: samples.map((p) => p[1]).join(','),
    hourly:
      'temperature_2m,precipitation_probability,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day',
    timezone: 'auto',
    forecast_days: 4,
    timeformat: 'unixtime',
  }
  const weather = await api.call(forecast, query, 'Open-Meteo · 13 checkpoints')
  if (
    !Array.isArray(weather) ||
    weather.length !== samples.length ||
    weather.some(
      (x) =>
        !x?.hourly?.time?.length ||
        !x.timezone ||
        !query.hourly
          .split(',')
          .every((k) => Array.isArray(x.hourly[k]) && x.hourly[k].length === x.hourly.time.length) ||
        !x.hourly.time.every((t, i) => Number.isFinite(t) && (!i || t - x.hourly.time[i - 1] === 3600)),
    )
  )
    throw new Issue('Incomplete forecast. Please retry.', 503)
  return {
    a,
    b,
    points,
    samples,
    indices,
    weather,
    distance: path.distance / 1000,
    ascent: path.ascend,
    at: Date.now(),
    routes: [geo, route, forecast],
  }
}
function decode(s, m) {
  let i = 0,
    x = 0,
    y = 0,
    out = []
  function part() {
    let b,
      n = 0,
      k = 0
    do {
      if (i >= s.length || k > 30) throw new Issue('Incomplete geometry')
      b = s.charCodeAt(i++) - 63
      n |= (b & 31) << k
      k += 5
    } while (b >= 32)
    return n & 1 ? ~(n >> 1) : n >> 1
  }
  while (i < s.length) {
    x += part()
    y += part()
    out.push([x / m, y / m])
  }
  if (out.length < 2) throw new Issue('Route too short.', 422)
  return out
}
export function split(p, n) {
  const indices = []
  const d = [0]
  for (let i = 1; i < p.length; i++)
    d.push(
      d[i - 1] +
        Math.hypot(p[i][0] - p[i - 1][0], (p[i][1] - p[i - 1][1]) * Math.cos((p[i][0] * Math.PI) / 180)),
    )
  const samples = Array.from({ length: n + 1 }, (_, j) => {
    const target = (d.at(-1) * j) / n
    let i = Math.max(
      1,
      d.findIndex((x) => x >= target - 1e-10),
    )
    const t = (target - d[i - 1]) / (d[i] - d[i - 1] || 1)
    indices.push(j === 0 ? 0 : j === n ? p.length - 1 : i)
    return p[i].map((x, k) => +(p[i - 1][k] + t * (x - p[i - 1][k])).toFixed(5))
  })
  return { indices, samples }
}
export const server = createServer(async (req, res) => {
  const send = (status, data) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
    res.end(JSON.stringify(data))
  }
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: https://tile.openstreetmap.org; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
  )
  if (!['127.0.0.1:' + port, 'localhost:' + port].includes(req.headers.host)) return send(403, {})
  if (req.url === '/plan' && req.method === 'POST') {
    if (
      req.headers.origin !== 'http://' + req.headers.host ||
      req.headers['content-type'] !== 'application/json'
    )
      return send(403, {})
    if (ongoing >= 3) return send(429, { error: 'Too many requests. Retry in a moment.' })
    ongoing++
    const trace = []
    try {
      let raw = ''
      for await (const chunk of req) {
        raw += chunk
        if (raw.length > 1024) throw new Issue('Query too long', 400)
      }
      let body
      try {
        body = JSON.parse(raw)
      } catch {
        throw new Issue('Invalid request', 400)
      }
      const data = await plan(body || {}, trace)
      send(200, { ...data, trace })
    } catch (e) {
      send(e.status || 500, {
        error:
          e instanceof Issue ? e.message : 'Unable to calculate this ride. Retry with different towns.',
        trace,
      })
    } finally {
      ongoing--
    }
    return
  }
  if (req.url === '/health') return send(200, { app: 'Slipstream', configured: Boolean(key) })
  const path = Object.hasOwn(files, req.url) && files[req.url]
  if (!path) return send(404, {})
  try {
    const data = await readFile(new URL(path, import.meta.url))
    res.writeHead(200, { 'content-type': types[extname(path)] })
    res.end(data)
  } catch {
    send(404, {})
  }
})
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  server.listen(port, '127.0.0.1', () => console.log('Slipstream http://127.0.0.1:' + port))
