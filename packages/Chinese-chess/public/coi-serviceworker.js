const assets = new Map([
  ['js', '8SufY7BooLNvHIJ0E4920e0J+uzdi0S07dF+7LTTIfc='],
  ['wasm', 'RH90tiV79tFIlWhEBElpp00woJQiE5HlzVME5DphvGI='],
  ['nnue', 'MW2jk51m7azHMKMTob3dsGGa0bgVix3FvYJErzNcVSs=']
].map(([ext, hash]) => [new URL('engine/w256.' + ext, self.location.href).href, 'sha256-' + hash]))

// 首次打开后立即开局时，预加载和引擎请求共用同一次下载。
const pending = new Map()
async function engineAsset (url) {
  if (!pending.has(url)) {
    pending.set(url, loadAsset(url).finally(() => pending.delete(url)))
  }
  return (await pending.get(url)).clone()
}

async function loadAsset (url) {
  const cache = await caches.open('chinese-chess-pikafish-v1')
  const hit = await cache.match(url)
  if (hit) return hit
  const response = await fetch(url, { integrity: assets.get(url) })
  if (response.ok) await cache.put(url, response.clone())
  return response
}

self.addEventListener('message', event => {
  if (event.data === 'preload') event.waitUntil(Promise.all([...assets.keys()].map(engineAsset)))
})

// GitHub Pages 无法配置响应头。只隔离人机入口和它需要的同源 Worker。
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  const asset = request.method === 'GET' && assets.has(url.href)
  if (asset && request.destination !== 'worker') {
    event.respondWith(engineAsset(url.href))
    return
  }
  const computer = request.mode === 'navigate' && url.searchParams.has('pikafish')
  if (!computer && request.destination !== 'worker') return
  // w256.js 也会作为 Emscripten 子 Worker 启动，需要同样的隔离头。
  const source = asset ? engineAsset(url.href) : fetch(request)
  event.respondWith(source.then(response => {
    if (!response.ok) return response
    const headers = new Headers(response.headers)
    headers.set('Cross-Origin-Embedder-Policy', 'require-corp')
    if (computer) headers.set('Cross-Origin-Opener-Policy', 'same-origin')
    return new Response(response.body, { status: response.status, headers })
  }))
})
