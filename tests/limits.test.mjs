import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {choices,pick,matches} from '../public/ride.mjs'
import {client} from '../router.mjs'

test('inclusive limits apply before ranking, with no fallback', () => {
  const row={rain:80,gust:30,dark:false,score:90}
  const limits={rain:80,gust:30,daylight:true}
  assert(matches(row,limits))
  for (const diff of [{rain:80.1},{gust:30.01},{dark:true},{rain:null},{gust:undefined}])
    assert.equal(pick([{...row,...diff}],limits),null)
  assert.equal(pick([],{}),null)
})
test('saved Amsterdam forecast distinguishes the same constraint from a town-only control',()=>{
  const d=JSON.parse(readFileSync(new URL('../docs/forecast-sample.json',import.meta.url)))
  const rows=x=>choices(x,22,d.at).filter(r=>r.date==='2027-01-01')
  const route=rows(d),town=rows({...d,weather:d.weather.map(()=>d.weather[0])})
  assert.equal(pick(route,{}),route[14])
  assert.equal(pick(route,{rain:80}),route[13])
  assert.equal(pick(town,{rain:80}),town[14])
  assert.deepEqual([town[14].rain,route[14].rain,route[13].rain],[73,88,77])
  assert.deepEqual([route[14],route[13]].map(r=>r.head.toFixed(1)),['8.8','12.7'])
  assert.equal(pick(route,{rain:20}),null)
})
test('streaming response skips notifications, comments and unrelated IDs',async t=>{
  t.mock.method(globalThis,'fetch',async(_,o)=>{
    const {method,id}=JSON.parse(o.body)
    if(method!=='tools/call')return Response.json({result:{}})
    const result={content:[{text:JSON.stringify({result:['geo','bike','weather']})}]}
    return new Response(': ping\r\n\r\ndata: progress\r\n\r\ndata: {"method":"notifications/message"}\r\n\r\ndata: {"id":999,"result":{}}\r\n\r\ndata: {"id":'+id+',\r\ndata: "result":'+JSON.stringify(result)+'}\r\n\r\n',{headers:{'Content-Type':'text/event-stream'}})
  })
  const trace=[]
  assert.deepEqual(await client('fixture',trace).discover(),['geo','bike','weather'])
  assert.equal(trace[0].tries,1)
})
test('empty HTTP 200 bodies appear as failed executions',async t=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json({result:{content:[{text:'{"result":{"status":200,"body":null}}'}]}}))
  const trace=[]
  await assert.rejects(client('fixture',trace).call('roads',{},'bike'),e=>e.status===422)
  assert.equal(trace[0].ok,false)
})


test('December 31 replay reproduces the unrestricted rain and gust tradeoff',()=>{
  const [ams,blr]=JSON.parse(readFileSync(new URL('../docs/routes.json',import.meta.url)))
  const rows=d=>choices(d,22,d.at).filter(r=>r.date==='2027-01-01')
  const control=d=>rows({...d,weather:d.weather.map(()=>d.weather[0])})
  for (const d of [ams,blr]) {
    const a=rows(d), b=control(d)
    assert.equal(a.length,24)
    assert.equal(pick(a),a[d===ams?10:7])
    assert.equal(pick(b),b[d===ams?12:7])
  }
  const hours=rows(ams)
  assert.deepEqual([hours[12],hours[10]].map(r=>[r.rain,r.gust]),[[83,42.1],[47,49]])
  assert.deepEqual([rows(blr)[7],rows(blr)[10]].map(r=>[r.rain,r.head.toFixed(1)]),[[0,'5.9'],[0,'8.3']])
})
