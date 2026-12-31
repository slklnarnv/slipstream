import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { client } from '../router.mjs'

const result = value => Response.json({ result: { content: [{ text: JSON.stringify({ result: value }) }] } })

test('missing discovery and RPC auth errors stop without executing a provider', async t => {
  for (const [response, status] of [
    [result(['geo', null, 'forecast']), 424],
    [Response.json({ error: { code: 403, message: 'private' } }), 401],
  ]) {
    const trace = []
    const stub = t.mock.method(globalThis, 'fetch', async (_, opts) =>
      JSON.parse(opts.body).method === 'tools/call' ? response : Response.json({result:{}}))
    await assert.rejects(client('test',trace).discover(), e => e.status === status)
    assert.equal(stub.mock.calls.length, 3)
    assert.equal(trace[0].ok, false)
    assert(!JSON.stringify(trace).includes('private'))
    stub.mock.restore()
  }
})

test('cold and warm plans pass provider outputs downstream and reject incomplete weather', async t => {
  process.env.PRODUCK_API_KEY = 'offline-test'
  const { server } = await import('../server.mjs')
  server.listen(0, '127.0.0.1')
  await once(server,'listening')
  t.after(() => server.close())
  const host = '127.0.0.1:' + (process.env.PORT || 4173)
  const weather = JSON.parse(readFileSync(new URL('../docs/forecast-sample.json', import.meta.url))).weather
  const calls = []
  t.mock.method(globalThis,'fetch', async (_, opts) => {
    const { method, params } = JSON.parse(opts.body)
    if (method !== 'tools/call') return Response.json({result:{}})
    if (params.name === 'search') return result(['cities','roads','weather'])
    const {route_id, query} = JSON.parse(params.arguments.code.split('produck.call(')[1].split(');return')[0])
    calls.push({route_id, query})
    const body = route_id === 'cities' ? [
      {name:'Wrong',country:'Finland',country_code:'FI',latitude:5,longitude:5},
      {name:query.name,country_code:'IN',latitude:0,longitude:query.name==='Alpha'?0:1},
    ] : route_id === 'roads' ? {distance:111000,points:'???_ibE'} : weather
    return result({status:200,body})
  })
  // Use node:http to supply the expected Host while listening on an ephemeral port.
  const {request} = await import('node:http')
  const send = () => new Promise((resolve,reject) => {
    const req = request({hostname:'127.0.0.1',port:server.address().port,path:'/plan',method:'POST',
      headers:{host,origin:'http://'+host,'content-type':'application/json'}}, res=>{
      let raw=''
      res.on('data', chunk=>raw+=chunk)
      res.on('end',()=>resolve({status:res.statusCode,data:JSON.parse(raw)}))
    })
    req.on('error',reject)
    req.end(JSON.stringify({from:'Alpha, IN',to:'Beta, IN'}))
  })
  const cold = await send()
  assert.equal(cold.status,200)
  assert.deepEqual(calls.map(c=>c.route_id),['cities','cities','roads','weather'])
  assert.deepEqual(calls[2].query.point,['0,0','0,1'])
  assert.equal(calls[2].query.profile,'bike')
  assert.deepEqual(calls[3].query.longitude.split(',').map(Number),cold.data.samples.map(p=>p[1]))
  assert.equal(cold.data.samples.length,13)
  assert.equal(cold.data.samples[6][1],0.5)
  assert.equal(cold.data.trace[0].name,'search')
  const now = Date.now()
  const warm = await send()
  assert.deepEqual(warm.data.trace.map(t=>t.name),['cache','cache','cache','cache','execute'])
  t.mock.method(Date,'now',()=>now+301000)
  const expired = await send()
  assert.deepEqual(expired.data.trace.map(t=>t.name),['search','cache','cache','cache','execute'])
  weather.pop()
  assert.equal((await send()).status,503)
  assert.equal(calls.length,7)
})
