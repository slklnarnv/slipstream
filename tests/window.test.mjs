import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {scenarios,bindingLimit} from '../public/window.mjs'
const [ams,blr]=JSON.parse(readFileSync(new URL('../docs/routes.json',import.meta.url)))
const day='2027-01-01'
const normal={slow:22,fast:22,by:840}
const band={...normal,slow:16,rain:80}
const solve=scenarios(ams,day,ams.at)

test('Utrecht by 14:00, recorded December 31, no weighted scores',()=>{
  const [a,b,c,d]=[normal,{...normal,rain:80},band,{...band,gust:40}].map(solve)
  for(const [plan,localHour] of [[a,12],[b,11],[c,10]]) {
    assert.equal(plan.rows.length,24)
    assert.equal(plan.latest.start,Date.UTC(2027,0,1,localHour-1))
  }
  assert.equal(c.latest.rides.length,7)
  const f=c.rows[11].failure
  assert.deepEqual([f.type,f.index,f.pace,f.ride.rain],['Rain',12,16,83])
  assert.equal(d.latest,undefined)
  assert.equal(d.fits.length,0)
  assert.equal(c.latest.rides[0].ride.gust,47.5)
})

test('tighter deadline or broader speed range never adds a start',()=>{
  for(const data of [ams,blr]) {
    const run=scenarios(data,day,data.at)
    const starts=options=>run(options).fits.map(r=>r.start)
    for(const slow of [12,16,20]){
      const base=starts({...band,slow})
      for(const options of [{...band,slow,by:780},{...band,slow:slow-1},{...band,slow,daylight:true}])
        assert(starts(options).every(t=>base.includes(t)))
    }
  }
})

test('deadline is inclusive to the instant in a half-hour zone, and never rolls into tomorrow',()=>{
  const exact={...blr,distance:44}
  const run=scenarios(exact,day,blr.at)
  const options={...normal,by:840}
  const t=Date.UTC(2027,0,1,6,30)
  assert.equal(run(options).latest.start,t)
  assert.equal(run({...options,by:839}).rows.find(r=>r.start===t).failure.type,'Late')
  assert.equal(run({...options,by:1439}).rows.at(-2).failure.type,'Late')
  assert.throws(()=>run({...options,slow:23}),RangeError)
})

test('a single intermediate speed can fail while endpoints pass',()=>{
  const data=structuredClone(ams)
  data.distance=60
  const start=Date.UTC(2027,0,1,8)
  for(const w of data.weather) w.hourly.precipitation_probability.fill(0)
  const h=data.weather[12].hourly
  const index=h.time.indexOf(start/1000+3*3600)
  h.precipitation_probability[index]=99
  function at(slow,fast) {
    return scenarios(data,day,data.at)({slow,fast,by:900,rain:80}).rows.find(r=>r.start===start)
  }
  assert.equal(at(15,15).failure,null)
  assert.equal(at(30,30).failure,null)
  assert.equal(at(15,30).failure.type,'Rain')
  h.precipitation_probability[index]=null
  assert.equal(at(15,30).failure.type,'Missing data')
})

test('first repeated deadline wins and a skipped deadline cannot be selected',()=>{
  const data=structuredClone(ams)
  data.distance=11
  function run(day,by) {
    const base=Date.parse(day+'T00:00Z')
    for(const w of data.weather)w.hourly.time=w.hourly.time.map((_,i)=>base/1000+(i-4)*3600)
    return scenarios(data,day,base-14400000)({...normal,by})
  }
  const fall=run('2027-10-31',150)
  assert.equal(fall.latest.start,Date.parse('2027-10-31T00:00Z'))
  assert.equal(fall.rows.length,25)
  const spring=run('2027-03-28',150)
  assert.equal(spring.invalidDeadline,true)
  assert.equal(spring.latest,undefined)
})

test('the gust floor holds other limits fixed and never loosens the actual request',()=>{
  const strict={...band,gust:40,daylight:false}
  const bound=bindingLimit(solve,strict)
  assert.equal(bound.key,'gust')
  assert.equal(bound.value,46.8)
  assert.equal(solve({...strict,gust:46.79}).fits.length,0)
  assert.equal(solve({...strict,gust:46.8}).latest.start,bound.start)
  assert.equal(solve(strict).latest,undefined)
  assert.equal(bindingLimit(solve,{...strict,daylight:true}).value,49)
})

test('fresh film capture has linked MCP observations and reproduces the changed gusts',()=>{
  const live=JSON.parse(readFileSync(new URL('../docs/validation.json',import.meta.url)))
  assert.deepEqual(live.trace.map(t=>t.name),['search','execute','execute','execute','execute'])
  assert(live.trace.every(t=>t.ok&&t.tries===1))
  assert(live.trace.slice(1).every(t=>t.status===200))
  assert.equal(new Set(live.trace.slice(1).map(t=>t.route)).size,3)
  const run=scenarios(live,day,live.at)
  const {latest}=run(band)
  assert.equal(latest.start,Date.UTC(2027,0,1,9))
  assert.equal(Math.max(...latest.rides.map(t=>t.ride.gust)),42.8)
  assert.equal(run({...band,gust:40}).latest,undefined)
})
