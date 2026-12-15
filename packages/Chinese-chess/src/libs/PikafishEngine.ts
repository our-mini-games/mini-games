import { createEngine } from 'pikafish-js'
import workerUrl from 'pikafish-js/engine.worker.js?url'

const start = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1'

export async function loadPikafish (progress: (status: string) => void, signal: AbortSignal) {
  const base = new URL(import.meta.env.BASE_URL + 'engine/', location.href)
  const engine = await createEngine({
    build: 'single-simd',
    jsUrl: new URL('w256.js', base).href,
    wasmUrl: new URL('w256.wasm', base).href,
    netUrl: new URL('w256.nnue', base).href,
    netSha256: '316da3939d66edacc730a313a1bdddb0619ad1b8158b1dc5bd8244af335c552b',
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
    async play (moves: string[]) {
      const result = await engine.play({ fen: start, moves: moves.slice(), movetime: 1000 })
      return result.bestmove
    }
  }
}
