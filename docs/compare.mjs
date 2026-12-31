// Reproduce the recorded Amsterdam to Utrecht example without any network access.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { choices, best } from '../public/ride.mjs'

const data = JSON.parse(readFileSync(new URL('./forecast-sample.json', import.meta.url)))
const timeZone = data.weather[0].timezone
const clock = new Intl.DateTimeFormat('en-GB', {timeZone, hour:'2-digit', minute:'2-digit'})
const fmt = t => clock.format(Math.round(t / 60000) * 60000)
const day = '2027-01-01'
const town = {...data, weather: data.weather.map(() => data.weather[0])}
const summarize = r => ({
  start: fmt(r.start), finish: fmt(r.end),
  daylight: r.parts.map(p => p.day ? 'D' : '-').join(''),
  dark: r.parts.filter(p => !p.day).length,
  peakPrecipPct: r.rain, peakGustKmh: r.gust
})

console.log('Forecast retrieved', new Date(data.at).toISOString(), 'for', day, timeZone)
for (const pace of [22, 12]) {
  const candidates = d => choices(d, pace, data.at).filter(r => r.date === day)
  const routeHours = candidates(data)
  const townHours = candidates(town)
  assert.equal(routeHours.length, 24)
  assert.deepEqual(routeHours.map(r => r.start), townHours.map(r => r.start))
  // Choose by the first point alone. Then inspect that start along the full route.
  const snapshot = routeHours.reduce((a,b) => b.parts[0].cost < a.parts[0].cost ? b : a)
  const route = best(routeHours)
  const townOnly = best(townHours)
  console.log(pace, 'km/h. D = daylight, - = dark at the nearest forecast hour.')
  console.table({
    'Start snapshot pick, evaluated along route': summarize(snapshot),
    'Slipstream pick, evaluated along route': summarize(route),
    'Amsterdam through time, evaluated in town': summarize(townOnly)
  })
  assert.equal(fmt(snapshot.start), '16:00')
  assert.equal(fmt(route.start), pace === 22 ? '14:00' : '12:00')
  if (pace === 22) {
    assert.equal(townOnly.start, route.start)
    assert.deepEqual([summarize(snapshot).dark, summarize(route).dark], [9, 0])
    assert.deepEqual([townOnly.rain, route.rain], [73, 88])
  }
}
