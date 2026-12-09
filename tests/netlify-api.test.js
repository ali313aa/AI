import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import handleRequest from '../netlify/server/index.mjs'

function setUpstream(context, origin) {
  const previous = process.env.API_UPSTREAM_URL
  process.env.API_UPSTREAM_URL = origin
  context.after(() => {
    if (previous === undefined) delete process.env.API_UPSTREAM_URL
    else process.env.API_UPSTREAM_URL = previous
  })
}

test('API rewrites precede the SPA fallback', async () => {
  const rules = await readFile(new URL('../public/_redirects', import.meta.url), 'utf8')
  assert.deepEqual(rules.trim().split(/\r?\n/).map(line => line.trim().split(/\s+/)), [
    ['/api', '/__wajhati_api', '200'],
    ['/api/*', '/__wajhati_api/:splat', '200'],
    ['/*', '/index.html', '200'],
  ])
})

test('rewritten API requests preserve method, query, and body', async context => {
  setUpstream(context, 'https://backend.example.test')
  const upstream = context.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.href, 'https://backend.example.test/api/incidents?format=json')
    assert.equal(options.method, 'POST')
    assert.equal(options.headers.get('content-type'), 'application/json')
    assert.deepEqual(await new Response(options.body).json(), { title: 'Sample incident' })
    return Response.json({ id: 42 }, { status: 201 })
  })

  const response = await handleRequest(new Request('https://site.example.test/__wajhati_api/incidents?format=json', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Sample incident' }),
  }))
  assert.equal(upstream.mock.callCount(), 1)
  assert.equal(response.status, 201)
  assert.deepEqual(await response.json(), { id: 42 })
})

test('preserves API status and rejects an upstream pointing at the same site', async context => {
  setUpstream(context, 'https://backend.example.test')
  const upstream = context.mock.method(globalThis, 'fetch', async () => Response.json({ error: 'Not found' }, { status: 404 }))
  const response = await handleRequest(new Request('https://site.example.test/api/unknown'))
  assert.equal(response.status, 404)
  assert.deepEqual(await response.json(), { error: 'Not found' })

  const loop = await handleRequest(new Request('https://backend.example.test/api/health'))
  assert.equal(loop.status, 503)
  assert.equal(upstream.mock.callCount(), 1)
})
