import test from 'node:test'
import assert from 'node:assert/strict'

// Exercise the deployed handler with no credential and no external network.
delete process.env.PRODUCK_API_KEY
process.env.VERCEL_PROJECT_PRODUCTION_URL='planner.example.test'
const headers={host:'planner.example.test',origin:'https://planner.example.test',
  'sec-fetch-site':'same-origin','content-type':'application/json','x-vercel-forwarded-for':'192.0.2.1'}
const valid={method:'POST',headers,body:{from:'Amsterdam',to:'Utrecht'}}
async function send(handler,options={}){
  const result={headers:{}}
  const res={setHeader:(key,value)=>result.headers[key]=value,status(code){result.code=code;return this},json(body){result.body=body;return this}}
  await handler({...valid,...options,headers:{...headers,...options.headers}},res)
  assert.equal(result.headers['Cache-Control'],'private, no-store')
  return result
}

test('hosted handler rejects unexpected methods, origin, content and body shape offline',async t=>{
  const {default:handler}=await import('../api/plan.mjs?invalid')
  t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected external fetch')})
  for(const [options,status] of [
    [{method:'GET'},405],
    [{headers:{host:'not-the-planner.test'}},403],
    [{headers:{origin:'https://different.test'}},403],
    [{headers:{'sec-fetch-site':'cross-site'}},403],
    [{headers:{'content-type':'text/plain'}},400],
    [{headers:{'content-length':'1025'}},400],
    [{body:'{invalid json'},400],
    [{body:{from:'Amsterdam',to:'Utrecht',route:'unexpected'}},400],
    [{body:{from:'<script>',to:'Utrecht'}},400],
    [{body:{from:'Amsterdam',to:42}},400],
  ])assert.equal((await send(handler,options)).code,status)
  const r=await send(handler)
  assert.equal(r.code,401)
  assert.equal(r.body.trace.length,0)
  assert.equal(globalThis.fetch.mock.calls.length,0)
})

test('per-instance per-IP and aggregate limits send a bounded retry response',async t=>{
  const {default:handler}=await import('../api/plan.mjs?limits')
  t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected external fetch')})
  for(let i=0;i<6;i++)assert.equal((await send(handler)).code,401)
  const seventh=await send(handler)
  assert.equal(seventh.code,429)
  assert.equal(seventh.headers['Retry-After'],'60')
  for(let i=2;i<=19;i++)assert.equal((await send(handler,{headers:{'x-vercel-forwarded-for':'192.0.2.'+i}})).code,401)
  const capped=await send(handler,{headers:{'x-vercel-forwarded-for':'192.0.2.20'}})
  assert.equal(capped.code,429)
  assert.equal(capped.headers['Retry-After'],'60')
  assert.equal(globalThis.fetch.mock.calls.length,0)
})
