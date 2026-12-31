const endpoint = 'https://agentic.tryproduck.com/mcp'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export class Issue extends Error {
  constructor(message, status = 502) {
    super(message)
    this.status = status
  }
}
export async function retry(call) {
  for (let n = 0; ; n++) {
    try {
      return await call(n)
    } catch (e) {
      if (n >= 2 || ![429, 502, 503, 504].includes(e.status)) throw e
      await sleep(400 * 3 ** n)
    }
  }
}
export function client(key, trace) {
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    Authorization: 'Bearer ' + key,
  }
  let i = 0
  async function rpc(method, params) {
    const res = await fetch(endpoint, {
      method: 'POST',
      redirect: 'error',
      headers,
      body: JSON.stringify({
        jsonrpc: '2.0',
        ...(method.startsWith('notifications') ? {} : { id: ++i }),
        method,
        params,
      }),
      signal: AbortSignal.timeout(23000),
    }).catch(() => {
      throw new Issue('Router unreachable. Check your connection.', 503)
    })
    if (res.headers.has('mcp-session-id')) headers['mcp-session-id'] = res.headers.get('mcp-session-id')
    if (!res.ok) throw statusError(res.status)
    let t = await res.text().catch(() => {
      throw new Issue('Incomplete router response.', 503)
    })
    if (!t.trim() && method === 'notifications/initialized') return
    if (res.headers.get('content-type')?.includes('text/event-stream'))
      t = t
        .split('\n')
        .find((l) => l.startsWith('data:'))
        ?.slice(5)
    let r = parseJSON(t)
    if (r.error) {
      if ([401, 403, 429].includes(r.error.code)) throw statusError(r.error.code)
      throw new Issue('Router request failed. Please retry.')
    }
    return r.result
  }
  let init
  async function tool(name, code, label, route) {
    const start = Date.now()
    let tries = 0
    try {
      const v = await retry(async (n) => {
        tries = n + 1
        if (!init)
          init = rpc('initialize', {
            protocolVersion: '2025-03-26',
            capabilities: {},
            clientInfo: { name: 'slipstream', version: '1.0' },
          })
            .then(() => rpc('notifications/initialized', {}))
            .catch((e) => {
              init = null
              throw e
            })
        await init
        const data = await rpc('tools/call', { name, arguments: { code } })
        if (data?.isError) {
          const message = data.content?.[0]?.text || ''
          if (/401|403|unauthorized|authentication/i.test(message)) throw statusError(401)
          if (/429|rate limit/i.test(message)) throw statusError(429)
          throw new Issue('Produck could not run ' + label)
        }
        const value = parseJSON(data?.content?.[0]?.text)
        if (value.error) {
          const msg = JSON.stringify(value.error)
          if (/401|unauthorized|403|authentication/i.test(msg)) throw statusError(401)
          if (/429|rate limit/i.test(msg)) throw statusError(429)
          throw new Issue('Router failed during ' + label)
        }
        if (value.result?.status >= 400) throw statusError(value.result.status)
        return value.result
      })
      trace.push({ name, label, route, tries, ms: Date.now() - start, ok: true, status: v?.status })
      return v
    } catch (e) {
      trace.push({
        name,
        label,
        route,
        tries,
        ms: Date.now() - start,
        ok: false,
        status: e.status || 502,
      })
      throw e
    }
  }
  return {
    async discover() {
      const routes = await tool(
        'search',
        `async()=>{const jobs=[['open-meteo-geocoding','search city','/v1/search'],['graphhopper','routing bike','/route'],['open-meteo','forecast hourly','/v1/forecast']];return Promise.all(jobs.map(async ([provider,q,path])=>{const r=await produck.search(q,{provider});const found=r.candidates.find(c=>c.method==='GET'&&c.path===path&&['instant','public'].includes(c.auth_status));return found?.routeId||null}))}`,
        'Discover 3 public or instant routes',
      )
      if (!Array.isArray(routes) || routes.length !== 3 || !routes.every(id => typeof id === 'string' && id)) {
        Object.assign(trace.at(-1), { ok: false, status: 424 })
        throw new Issue('One provider is unavailable in your Produck account.', 424)
      }
      return routes
    },
    async call(route, query, label, select = 'r.body') {
      const v = await tool(
        'execute',
        `async()=>{const r=await produck.call(${JSON.stringify({ route_id: route, query })});return {status:r.status,body:r.status===200?(${select}):null}}`,
        label,
        route,
      )
      if (v.status !== 200 || !v.body) throw new Issue('No usable response from ' + label, 422)
      return v.body
    },
  }
}
function parseJSON(s) {
  try {
    const result = JSON.parse(s)
    if (!result) throw Error()
    return result
  } catch {
    throw new Issue('Malformed router response. Please try again.', 502)
  }
}
function statusError(s) {
  if (s === 401 || s === 403)
    return new Issue('Router access denied. Check your Produck key or provider connection.', 401)
  if (s === 429) return new Issue('Rate limit reached. Wait a minute and retry.', 429)
  if (s === 400 || s === 404 || s === 422)
    return new Issue('No matching route. Try two closer towns connected by roads.', 422)
  return new Issue('Provider temporarily unavailable. Retry shortly.', 503)
}
