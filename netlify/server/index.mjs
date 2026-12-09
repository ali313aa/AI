const apiPath = /^\/(?:api|__wajhati_api)(?=\/|$)/
const requestHeaders = ['accept', 'authorization', 'content-type']
const responseHeaders = ['content-type', 'content-disposition', 'retry-after', 'www-authenticate']

export const config = {
  path: ['/api', '/api/*', '/__wajhati_api', '/__wajhati_api/*'],
}

function selectHeaders(source, names) {
  return new Headers(names.flatMap(name => source.has(name) ? [[name, source.get(name)]] : []))
}

function errorResponse(error, status) {
  return Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } })
}

export default async function handleRequest(request) {
  const incoming = new URL(request.url)
  if (!apiPath.test(incoming.pathname)) return errorResponse('API endpoint not found.', 404)

  let upstream
  try {
    upstream = new URL(process.env.API_UPSTREAM_URL)
  } catch {
    return errorResponse('API upstream is not configured.', 503)
  }
  if (upstream.protocol !== 'https:' || upstream.username || upstream.password || upstream.pathname !== '/' ||
      upstream.search || upstream.hash || upstream.hostname === incoming.hostname) {
    return errorResponse('API upstream is not configured correctly.', 503)
  }

  upstream.pathname = incoming.pathname.replace(apiPath, '/api')
  upstream.search = incoming.search
  const options = {
    method: request.method,
    headers: selectHeaders(request.headers, requestHeaders),
    redirect: 'manual',
    signal: AbortSignal.timeout(15_000),
  }
  if (request.body && request.method !== 'GET' && request.method !== 'HEAD') {
    options.body = request.body
    options.duplex = 'half'
  }

  try {
    const response = await fetch(upstream, options)
    if (response.status >= 300 && response.status < 400 && response.status !== 304) {
      await response.body?.cancel()
      return errorResponse('API upstream returned an unexpected redirect.', 502)
    }
    const headers = selectHeaders(response.headers, responseHeaders)
    headers.set('Cache-Control', 'no-store')
    return new Response(response.body, { status: response.status, headers })
  } catch (error) {
    return error.name === 'TimeoutError'
      ? errorResponse('API upstream timed out.', 504)
      : errorResponse('API upstream is unavailable.', 502)
  }
}
