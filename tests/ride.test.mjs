import test from 'node:test'
import assert from 'node:assert/strict'
import { choices, best, gpx, exposure, dateKey } from '../public/ride.mjs'
import { split } from '../server.mjs'

function fixture() {
  const base = Date.parse('2026-12-31T18:30:00Z') / 1000
  const arr = (n) => Array(7).fill(n)
  const hourly = {
    time: arr(0).map((_, i) => base + i * 3600),
    wind_direction_10m: arr(0),
    wind_speed_10m: arr(7),
    temperature_2m: arr(20),
    wind_gusts_10m: arr(20),
    is_day: arr(1),
    precipitation_probability: arr(0),
  }
  return {
    weather: [0, 1, 2].map(() => ({ timezone: 'Asia/Kolkata', hourly: structuredClone(hourly) })),
    distance: 40,
    samples: [
      [12, 77],
      [12.2, 77],
      [12.4, 77],
    ],
  }
}
test('meteorological from-direction projects onto a moving rider', () => {
  assert.equal(exposure(12, 0, 0), 12)
  assert.equal(exposure(12, 180, 0), -12)
  assert.ok(Math.abs(exposure(12, 90, 0)) < 1e-10)
})
test('speed changes the optimal start when a shower moves through', () => {
  const d = fixture()
  d.weather[2].hourly.precipitation_probability[2] = 95
  assert.equal(best(choices(d, 20, 0)).start, Date.parse('2026-12-31T19:30Z'))
  assert.equal(best(choices(d, 40, 0)).start, Date.parse('2026-12-31T18:30Z'))
  assert.equal(choices(d, 20, 0)[0].rain, 95)
  assert.equal(choices(d, 40, 0)[0].rain, 0)
})
test('local dates use the departure zone across midnight, half-hour offsets and DST', () => {
  const ts = Date.parse('2026-12-31T18:30Z')
  assert.equal(dateKey(ts, 'Asia/Kolkata'), '2027-01-01')
  assert.equal(dateKey(ts, 'Europe/Amsterdam'), '2026-12-31')
  assert.equal(dateKey(Date.parse('2026-07-10T22:30Z'), 'Europe/Amsterdam'), '2026-07-11')
  assert.equal(choices(fixture(), 20, ts + 1)[0].start, ts + 3600000)
})
test('unavailable rain is never treated as dry, incomplete arrivals are excluded', () => {
  const d = fixture()
  d.weather[2].hourly.precipitation_probability[2] = null
  const c = choices(d, 20, 0)
  assert.equal(c.length, 4)
  assert.equal(c.at(-1).end, d.weather[0].hourly.time.at(-1) * 1000)
})
test('daylight and gust penalties count even at one checkpoint', () => {
  const d = fixture(),
    baseline = choices(d, 20, 0)[0]
  d.weather[1].hourly.is_day[1] = 0
  d.weather[2].hourly.wind_gusts_10m[2] = 54
  const bad = choices(d, 20, 0)[0]
  assert.ok(bad.dark && bad.score < baseline.score)
  assert.equal(bad.gust, 54)
})
test('checkpoints are spaced by length, with stable order along a bend', () => {
  const p = [
      [0, 0],
      [0, 0.25],
      [0, 1],
      [1, 1],
    ],
    { samples, indices } = split(p, 12)
  assert.equal(samples.length, 13)
  assert.deepEqual(samples[6], [0, 1])
  assert.deepEqual(samples.at(-1), p.at(-1))
  assert.ok(indices.every((v, i) => !i || v >= indices[i - 1]))
})
test('export preserves every coordinate and escapes XML', () => {
  const xml = gpx({
    a: { name: 'A&B' },
    b: { name: '<End>' },
    points: [
      [10, 14],
      [10.1, 15],
    ],
  })
  assert.match(xml, /A&amp;B to &lt;End&gt;/)
  assert.equal(xml.match(/<trkpt /g).length, 2)
})
