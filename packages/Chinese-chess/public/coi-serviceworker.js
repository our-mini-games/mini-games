// GitHub Pages 无法配置响应头。只隔离大师入口和它需要的同源 Worker。
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  const master = request.mode === 'navigate' && url.searchParams.has('pikafish')
  if (!master && request.destination !== 'worker') return
  event.respondWith(fetch(request).then(response => {
    if (!response.ok) return response
    const headers = new Headers(response.headers)
    headers.set('Cross-Origin-Embedder-Policy', 'require-corp')
    if (master) headers.set('Cross-Origin-Opener-Policy', 'same-origin')
    return new Response(response.body, { status: response.status, headers })
  }))
})
