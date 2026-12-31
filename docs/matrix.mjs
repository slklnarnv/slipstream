import { readFileSync, writeFileSync } from 'node:fs'
import { choices, pick } from '../public/ride.mjs'
import assert from 'node:assert/strict'

const url = file => new URL(file, import.meta.url)
const read = file => JSON.parse(readFileSync(url(file)))
const inputs = [read('forecast-sample.json'), ...read('routes.json'),read('validation.json')]
const settings = [
  ['Unrestricted', {}], ['Rain ≤80%', {rain:80}], ['Rain ≤60%', {rain:60}],
  ['Gusts ≤30 km/h', {gust:30}], ['Daylight', {daylight:true}]
]
const lines = ['# When do town and route disagree?', '',
  'All recorded dates including partial days, at 12 and 22 km/h. Each limit is applied separately to both models. Same and different count only pairs with two picks. Empty means no qualifying departure. These overlapping scenarios measure sensitivity, not accuracy.', '',
  '| Rider preference | Same hour | Different hour | Town empty only | Route empty only | Both empty |',
  '| --- | ---: | ---: | ---: | ---: | ---: |']
const details = []
const totals = settings.map(()=>[0,0,0,0,0])
for (const r of inputs) {
  const timeZone = r.weather[0].timezone
  const fmt = new Intl.DateTimeFormat('en-GB',{timeZone,hour:'2-digit',minute:'2-digit'})
  const show = row => row ? fmt.format(row.start) : '–'
  details.push('', '## '+timeZone+' · '+new Date(r.at).toISOString(), '',
    'Each cell shows town → route in local time. A dash means no match.', '',
    '| Ride date | km/h | Starts | '+settings.map(([s])=>s).join(' | ')+' |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |')
  for (const speed of [12,22]) {
    const route = choices(r,speed,r.at)
    const town = choices({...r,weather:r.weather.map(()=>r.weather[0])},speed,r.at)
    assert.deepEqual(route.map(h=>h.start),town.map(h=>h.start))
    for (const day of new Set(route.map(h=>h.date))) {
      const onDay = h => h.date===day
      const a=town.filter(onDay), b=route.filter(onDay)
      const results=settings.map(([,limits],i)=>{
        const t=pick(a,limits), f=pick(b,limits)
        totals[i][t && f ? Number(t.start!==f.start) : f ? 2 : t ? 3 : 4]++
        return show(t)+' → '+show(f)
      })
      details.push('| '+[day,speed,a.length,...results].join(' | ')+' |')
    }
  }
}
settings.forEach(([s],i)=>lines.push('| '+[s,...totals[i]].join(' | ')+' |'))
const result=[...lines,...details,''].join('\n')
if(process.argv.includes('--check')) assert.equal(readFileSync(url('matrix.md'),'utf8').replaceAll('\r\n','\n'),result)
else writeFileSync(url('matrix.md'),result)

