import { describe, expect, test, vi } from 'vitest'
import { Camp, createServer, initChessPieces } from 'chinese-chess-service'
import { createEngine } from 'pikafish-js'
import { decodeMove, encodeMove } from '@/libs/XiangqiNotation.js'
import { loadPikafish } from '@/libs/PikafishEngine.js'

vi.mock('pikafish-js', () => ({ createEngine: vi.fn() }))
vi.mock('pikafish-js/engine.worker.js?url', () => ({ default: 'worker.js' }))

describe('皮卡鱼走法', () => {
  test('左右边线和红黑底线均按红方视角编码', () => {
    expect(encodeMove({ x: 1, y: 10 }, { x: 9, y: 1 })).toBe('a0i9')
    expect(encodeMove({ x: 9, y: 10 }, { x: 1, y: 1 })).toBe('i0a9')
  })

  test('按规则库落子事件记录走法，重开后重新计谱', () => {
    const server = createServer()
    const red = { id: 'r', isReady: false, firstCamp: Camp.RED }
    const black = { id: 'b', isReady: false, firstCamp: Camp.BLACK }
    for (const user of [red, black]) {
      server.join(user)
      server.readyOrCancelReady(user, true)
    }
    const moves: string[] = []
    server.on('piece:move', () => {
      const [from, to] = server.context.movePath
      moves.push(encodeMove(from, to))
    })
    server.start()
    for (const uci of ['b2e2', 'b9c7', 'b0c2', 'c6c5']) {
      const { from, to } = decodeMove(uci, server.context)
      const user = server.context.currentCamp === Camp.RED ? red : black
      server.moveOrSelect(user, from)
      server.moveOrSelect(user, to)
    }
    expect(moves).toEqual(['b2e2', 'b9c7', 'b0c2', 'c6c5'])
    expect(server.restart()).toBe(true)
    expect(server.context.manual).toHaveLength(0)
    expect(server.context.currentCamp).toBe(Camp.RED)
  })

  test.each(['0000', 'j2e2', 'a0a9', 'a1a2', 'b9c7', 'b2e2x'])('拒绝非法或非本方走法 %s', move => {
    expect(() => decodeMove(move, { chessPieces: initChessPieces(), currentCamp: Camp.RED })).toThrow()
  })

  test('复用引擎，传入完整走法快照并在退出时释放', async () => {
    const play = vi.fn().mockResolvedValue({ bestmove: 'b9c7' })
    const dispose = vi.fn()
    vi.mocked(createEngine).mockResolvedValue({ play, dispose } as unknown as Awaited<ReturnType<typeof createEngine>>)
    vi.stubGlobal('location', { href: 'https://example.org/mini-games/chinese-chess/' })
    try {
      const engine = await loadPikafish(vi.fn(), new AbortController().signal)
      const moves = ['b2e2']
      expect(await engine.play(moves, 'master')).toBe('b9c7')
      moves.push('b9c7', 'b0c2')
      for (const level of ['easy', 'medium', 'hard'] as const) {
        await engine.play(moves, level)
      }
      expect(play.mock.calls.slice(1).map(([params]) => params.depth)).toEqual([1, 3, 6])
      expect(createEngine).toHaveBeenCalledTimes(1)
      expect(play.mock.calls[0][0]).toMatchObject({ moves: ['b2e2'], movetime: 1000 })
      expect(play.mock.calls[1][0].moves).toEqual(moves)
      engine.dispose()
      expect(dispose).toHaveBeenCalledTimes(1)
    } finally {
      Reflect.deleteProperty(globalThis, 'location')
    }
  })
})
