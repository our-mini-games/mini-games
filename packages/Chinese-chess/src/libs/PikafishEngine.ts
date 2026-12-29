import { createEngine } from 'pikafish-js'
import workerUrl from 'pikafish-js/engine.worker.js?url'

export const levels = { easy: '低', medium: '中', hard: '高', master: '大师' }
export type Difficulty = keyof typeof levels
const limits = {
  easy: { depth: 1 },
  medium: { depth: 3 },
  hard: { depth: 6 },
  master: { movetime: 1000 }
}

export async function preparePikafish () {
  await navigator.serviceWorker.register(import.meta.env.BASE_URL + 'coi-serviceworker.js')
  const registration = await navigator.serviceWorker.ready
  registration.active!.postMessage('preload')
}

// 静态站点需由 Service Worker 为人机入口添加跨源隔离响应头。
export async function enterPikafish (level: Difficulty) {
  if (window.crossOriginIsolated) return true
  if (new URL(location.href).searchParams.has('pikafish')) return false
  await preparePikafish()
  const url = new URL(location.href)
  url.searchParams.set('pikafish', level)
  location.replace(url)
  return false
}

const start = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1'

export async function loadPikafish (progress: (status: string) => void, signal: AbortSignal) {
  const base = new URL(import.meta.env.BASE_URL + 'engine/', location.href)
  const engine = await createEngine({
    build: 'single-simd',
    jsUrl: new URL('w256.js', base).href,
    wasmUrl: new URL('w256.wasm', base).href,
    netUrl: new URL('w256.nnue', base).href,
    netSha256: '316da3939d66edacc730a313a1bdddb0619ad1b8158b1dc5bd8244af335c552b',
    cacheNet: false, // 由 Service Worker 统一缓存三份资源
    threads: 1,
    hashMB: 16,
    workerFactory: () => {
      const worker = new Worker(workerUrl)
      signal.addEventListener('abort', () => worker.terminate(), { once: true })
      return worker
    },
    onNetProgress: ({ loaded, total }) => {
      if (total && !signal.aborted) progress('加载 ' + Math.floor(100 * loaded / total) + '%')
    }
  })
  return {
    dispose: () => engine.dispose(),
    async play (moves: string[], level: Difficulty) {
      const result = await engine.play({ fen: start, moves: moves.slice(), ...limits[level] })
      return result.bestmove
    }
  }
}
