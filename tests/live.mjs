// Opt-in. Requires a running local server, network access and a configured router key.
import assert from 'node:assert/strict'
import { choices, best, gpx } from '../public/ride.mjs'
const url = 'http://127.0.0.1:' + (process.env.PORT || 4173)
for (const [from, to, zone] of [
  ['Amsterdam', 'Utrecht', 'Europe/Amsterdam'],
  ['Bengaluru', 'Devanahalli', 'Asia/Kolkata'],
]) {
  const response = await fetch(url + '/plan', {
    method: 'POST',
    headers: { origin: url, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to }),
    signal: AbortSignal.timeout(80000),
  })
  const data = await response.json()
  assert.equal(response.status, 200, data.error)
  assert.equal(data.weather.length, 13)
  assert.equal(data.weather[0].timezone, zone)
  assert(['search','cache'].includes(data.trace[0].name))
  assert.equal(data.trace.at(-1).name, 'execute')
  assert(data.trace.every((r) => r.ok))
  assert.equal(new Set(data.trace.map((r) => r.route).filter(Boolean)).size, 3)
  assert.equal(gpx(data).match(/<trkpt /g).length, data.points.length)
  console.log(from, '→', to, zone, data.trace.map((r) => r.name).join(', '))
  const departures = choices(data, 22)
  assert(departures.length > 0, 'No usable forecast')
  const days = [...new Set(departures.map((d) => d.date))].slice(0, 3)
  const clock = (t) =>
    new Date(Math.round(t / 60000) * 60000).toLocaleTimeString('en-GB', {
      timeZone: zone,
      hour: '2-digit',
      minute: '2-digit',
    })
  for (const date of days) {
    for (const speed of [12, 22]) {
      const slots = choices(data, speed).filter((s) => s.date === date)
      if (!slots.length) continue
      const option = best(slots)
      assert(option.score >= 0 && option.score <= 100 && option.parts.length === 13)
      console.log(
        date,
        speed + ' km/h',
        clock(option.start),
        'to',
        clock(option.end),
        'score',
        Math.round(option.score),
        'peak rain',
        option.rain + '%',
      )
    }
  }
}
