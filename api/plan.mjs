import {plan} from '../server.mjs'
import {Issue} from '../router.mjs'
import {createHash} from 'node:crypto'

// Per-instance guardrails. Never use these as a billing cap.
const buckets=new Map()
let running=0
function permit(id,limit) {
  const now=Date.now()
  for(const [k,b] of buckets)if(now>=b.until)buckets.delete(k)
  if(!buckets.has(id))buckets.set(id,{until:now+60000,used:0})
  return ++buckets.get(id).used<=limit
}
export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store')
  const send=(code,data)=>res.status(code).json(data)
  if(req.method!=='POST')return send(405,{error:'Use the route planner.'})
  const host=process.env.VERCEL_PROJECT_PRODUCTION_URL
  if(!host||req.headers.host!==host||req.headers.origin!=='https://'+host||
    req.headers['sec-fetch-site']!=='same-origin')return send(403,{error:'Open the production planner.'})
  if(req.headers['content-type']?.split(';')[0]!=='application/json'||Number(req.headers['content-length'])>1024)
    return send(400,{error:'Send two town names.'})
  let body
  try {body=typeof req.body==='string'?JSON.parse(req.body):req.body}
  catch{return send(400,{error:'Send two town names.'})}
  if(!body||Object.keys(body).length!==2||![body.from,body.to].every(t=>
    typeof t==='string'&&t.length<=65&&/^[\p{L}\p{M}\d .,'’()\-]+$/u.test(t)))
    return send(400,{error:'Enter town names, optionally followed by a country code.'})
  const ip=req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||'unknown'
  const id=createHash('sha256').update(String(ip)).digest('hex')
  if(running>=3||!permit(id,6)||!permit('all',24)){
    res.setHeader('Retry-After','60')
    return send(429,{error:'The demo is busy. Try again in a minute.'})
  }
  const trace=[]
  running++
  try {
    const ride=await plan(body,trace)
    return send(200,{...ride,trace})
  } catch(e){
    return send(e instanceof Issue?e.status:502,{error:e instanceof Issue?e.message:'Unable to plan this route.',trace})
  } finally {running--}
}