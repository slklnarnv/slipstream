import test from 'node:test'
import assert from 'node:assert/strict'
import { client, Issue, retry } from '../router.mjs'
import { once } from 'node:events'
test('missing credentials stay local and non-browser origins cannot use the router', async (t) => {
  const previous = process.env.PRODUCK_API_KEY
  delete process.env.PRODUCK_API_KEY
  const { server } = await import('../server.mjs')
  const http = await import('node:http')
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    if (previous) process.env.PRODUCK_API_KEY = previous
  })
  const host = '127.0.0.1:' + (process.env.PORT || 4173)
  const go = (origin) =>
    new Promise((resolve, reject) => {
      const req = http.request(
        {
          host: '127.0.0.1',
          port: server.address().port,
          path: '/plan',
          method: 'POST',
          headers: { host, origin, 'Content-Type': 'application/json' },
        },
        (r) => {
          r.resume()
          resolve(r.statusCode)
        },
      )
      req.on('error', reject)
      req.end('{}')
    })
  assert.equal(await go('http://' + host), 401)
  assert.equal(await go('https://example.org'), 403)
})
test('a rejected key is never echoed or retried', async (t) => {
  const stub = t.mock.method(
    globalThis,
    'fetch',
    async () => new Response('redaction-canary', { status: 401 }),
  )
  const trace = []
  await assert.rejects(
    client('redaction-canary', trace).discover(),
    (e) => e.status === 401 && !e.message.includes('canary'),
  )
  assert.equal(stub.mock.calls.length, 1)
  assert.equal(trace[0].tries, 1)
  assert(!JSON.stringify(trace).includes('canary'))
})
test('rate limit retries stop after three attempts', async () => {
  let attempts = 0
  await assert.rejects(
    retry(async () => {
      attempts++
      throw new Issue('slow down', 429)
    }),
    (e) => e.status === 429,
  )
  assert.equal(attempts, 3)
})
test('temporary failure recovers and session header is reused across streamable HTTP', async (t) => {
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const { method, id } = JSON.parse(init.body)
    assert.equal(url, 'https://agentic.tryproduck.com/mcp')
    if (method === 'initialize')
      return Response.json({ result: {} }, { headers: { 'mcp-session-id': 'test' } })
    assert.equal(init.headers['mcp-session-id'], 'test')
    if (method === 'notifications/initialized') return new Response(null, { status: 202 })
    if (++calls === 1) return new Response(null, { status: 503 })
    const result = { content: [{ text: JSON.stringify({ result: ['a', 'b', 'c'] }) }] }
    return new Response('event: message\ndata: ' + JSON.stringify({ id, result }) + '\n\n', {
      headers: { 'Content-Type': 'text/event-stream' },
    })
  })
  const trace = []
  assert.deepEqual(await client('local-only', trace).discover(), ['a', 'b', 'c'])
  assert.equal(trace[0].tries, 2)
  assert.equal(trace[0].ok, true)
})
test('bad routes fail closed without retrying invalid requests', async () => {
  let tries = 0
  await assert.rejects(
    retry(async () => {
      tries++
      throw new Issue('invalid input', 422)
    }),
    (e) => e.status === 422,
  )
  assert.equal(tries, 1)
})
