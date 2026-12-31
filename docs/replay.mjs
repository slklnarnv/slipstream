import { readFileSync, writeFileSync } from 'node:fs'
import { choices, best, dateKey } from '../public/ride.mjs'
import assert from 'node:assert/strict'

const sample = JSON.parse(readFileSync(new URL('forecast-sample.json', import.meta.url)))
const town = { ...sample, weather: sample.weather.map(() => sample.weather[0]) }
const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: sample.weather[0].timezone, hour: '2-digit', minute: '2-digit'
})
const time = t => clock.format(Math.round(t / 60000) * 60000)
const dark = r => r.parts.filter(p => !p.day).length
const panels = []
let matches = 0, fullDays = 0
for (const speed of [22, 12]) {
  const route = choices(sample, speed, sample.at)
  const origin = choices(town, speed, sample.at)
  assert.deepEqual(route.map(r => r.start), origin.map(r => r.start))
  for (const date of new Set(route.map(r => r.date))) {
    const hours = route.filter(r => r.date === date)
    const local = best(origin.filter(r => r.date === date))
    const pick = best(hours)
    const townAtPick = origin.find(r => r.start === pick.start)
    if (pick.start === local.start) matches++
    if (hours.length === 24) {
      fullDays++
      assert.equal(pick.start, local.start)
    }
    const snapshot = hours.reduce((a,b) => b.parts[0].cost < a.parts[0].cost ? b : a)
    const finish = r => time(r.end) + (dateKey(r.end, sample.weather[0].timezone) === date ? '' : ' +1')
    const row = (name, r) => {
      const actual = hours.find(x => x.start === r.start)
      const townPeak = origin.find(x => x.start === r.start).rain
      return `<tr><th scope="row">${name}</th><td>${time(r.start)}</td><td>${finish(r)}</td><td>${dark(actual)}/13</td><td>${townPeak}%</td><td>${actual.rain}%</td></tr>`
    }
    const dots = pick.parts.map(p => `<li><b>${time(p.when)}</b><span style="height:${p.rain}px"></span>${p.rain}%<small>${p.day?'Day':'Dark'}</small></li>`).join('')
    panels.push(`<details ${date==='2027-01-01'?'open':''}>
      <summary>${date} &nbsp; · &nbsp; ${speed} km/h &nbsp; · &nbsp; ${hours.length} starts</summary>
      <div class="recap"><strong>${time(pick.start)} → ${finish(pick)}</strong>
        <span>Peak rain for this ride</span><b>${townAtPick.rain}% in town · ${pick.rain}% on route</b></div>
      <small class="hint">Scroll sideways for all columns and checkpoints →</small>
      <div tabindex="0" role="region" aria-label="Compare departures"><table><thead><tr><th>Method</th><th>Leave</th><th>Arrive</th><th>Route dark</th><th>Town peak</th><th>Route peak</th></tr></thead>
      <tbody>${row('Start snapshot',snapshot)}${row('Town over time',local)}${row('Full route',pick)}</tbody></table></div>
      <p>Full route pick · rain chance at each checkpoint</p><div tabindex="0" role="region" aria-label="Rain chance along the ride"><ol>${dots}</ol></div>
      <p>All starts · route score out of 100</p><div class="grid">${hours.map(r=>`<span ${r===pick?'class="top"':''}>${time(r.start)} <b>${r.score.toFixed(1)}</b>${r===pick?' <small>Best</small>':''}</span>`).join('')}</div></details>`)
  }
}
assert.deepEqual([panels.length, matches, fullDays], [8, 5, 4])
const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Slipstream · Offline replay</title>
<style>
body{background:#eff5ff;color:#112747;font:16px/1.5 system-ui;margin:4vw auto;padding:0 4vw;max-width:960px}
h1{font-size:clamp(26px,5vw,46px);letter-spacing:-.04em;margin:10px 0}
strong,summary{color:#1949bd}details{background:white;border-radius:16px;margin:14px 0;padding:18px}
summary{cursor:pointer;font-weight:700}div{overflow:auto}table,ol{width:100%;min-width:660px;text-align:left;border-collapse:collapse}
th,td{padding:9px;border-bottom:1px solid #dce5f5}tbody tr:last-child,.top{background:#c6f6eb}
ol{display:flex;list-style:none;padding:0}li{flex:1;display:flex;flex-direction:column;justify-content:end;align-items:center;font-size:14px}
li span{background:#2958de;width:55%;border-radius:5px 5px 0 0;margin:6px 0;min-height:2px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:6px}
.grid span{border:1px solid #dce5f5;border-radius:8px;padding:6px;text-align:center;font-size:14px}
.recap{display:flex;gap:4px 12px;flex-wrap:wrap;align-items:center;background:#eff5ff;padding:12px 14px;border-radius:10px;margin-top:12px}
.recap strong{font-size:21px;margin-right:auto}.recap b{color:#10483c}
.hint{display:none}.top small{display:block;font-weight:700;color:#164b41}
:focus-visible{outline:3px solid #254fed;outline-offset:3px}
@media(max-width:770px){
 .recap{display:grid;gap:1px;font-size:14px}
 .hint{display:block;color:#445d7b;margin:12px 0 4px}
 details{padding:14px}summary{font-size:14px}
}
</style>
<strong>SLIPSTREAM &nbsp; / &nbsp; OFFLINE REPLAY</strong>
<h1>Amsterdam → Utrecht</h1>
43.2 km · Europe/Amsterdam · Forecast captured 30 Dec 2026 at 17:04 UTC
<p>Historical example only. On 1 January, slowing from 22 to 12 km/h shifts the top start from 14:00 to noon. Town and route agree on both start times. At 22 km/h, peak rain chance is 73% in town and 88% along the route.</p>
<p>Snapshot uses the first point at departure. Town repeats Amsterdam weather along the ride. Full route uses local weather. Compare both forecast peaks and dark checkpoints at each chosen start. Arrivals use constant speed and nearest-hour weather. Peak means the highest single probability.</p>
${panels.join('')}
<p>Town and route agree on the top start in 5 of 8 comparisons, including all four with 24 starts. All three differences occur on the first and last dates, which have partial coverage. +1 means the next day. Scores reflect preferences, not safety. See README for weights.</p>
<footer>Open-Meteo forecast (CC BY 4.0, summarized) · GraphHopper via Produck MCP · © OpenStreetMap contributors · openstreetmap.org/copyright · creativecommons.org/licenses/by/4.0/</footer></html>`
const file = new URL('replay.html', import.meta.url)
if (process.argv.includes('--check')) assert.equal(readFileSync(file,'utf8').replaceAll('\r\n','\n'), html)
else writeFileSync(file, html)
