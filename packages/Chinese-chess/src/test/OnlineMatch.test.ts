import { describe, expect, test, vi } from 'vitest'

// The package reads canvas pixel density when importing its browser entry.
vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({}) }) })
vi.stubGlobal('window', { devicePixelRatio: 1 })
const { Camp, GameStatus } = await import('chinese-chess-service')
const { createMatch } = await import('@/libs/OnlineMatch.js')

const ready = { type: 'ready', firstCamp: Camp.RED } as const
const select = { type: 'move', point: { x: 1, y: 7 } } as const
const advance = { type: 'move', point: { x: 1, y: 6 } } as const

describe('好友对战', () => {
  test('双方准备后开局，只有当前阵营可以落子', () => {
    const match = createMatch('甲', '乙')
    expect(match.apply('host', select)).toBeUndefined()
    const before = match.apply('host', ready)!
    expect(match.apply('guest', ready)?.context.status).toBe(GameStatus.Playing)
    expect(before.context.status).toBe(GameStatus.Init)
    expect(match.apply('guest', select)).toBeUndefined()
    match.apply('host', select)
    expect(match.apply('host', advance)?.context.manual).toHaveLength(1)
    expect(match.apply('host', select)).toBeUndefined()
  })

  test('换阵营须由另一方同意，拒绝后保留原阵营', () => {
    const match = createMatch('甲', '乙')
    const swap = { type: 'request', kind: 'swap' } as const
    match.apply('guest', swap)
    expect(match.apply('guest', { type: 'reply', agree: true })).toBeUndefined()
    match.apply('host', { type: 'reply', agree: false })
    expect(match.snapshot().context.players?.red?.id).toBe('host')
    match.apply('host', swap)
    match.apply('guest', { type: 'reply', agree: true })
    expect(match.snapshot().context.players?.red?.id).toBe('guest')
  })

  test('悔棋等待期间锁定局面，同意后恢复上一手，投降后可再开一局', () => {
    const match = createMatch('甲', '乙')
    match.apply('host', ready)
    match.apply('guest', ready)
    const undo = { type: 'request', kind: 'undo' } as const
    expect(match.apply('guest', undo)).toBeUndefined()
    match.apply('host', select)
    match.apply('host', advance)
    expect(match.apply('host', undo)?.pending?.from).toBe('host')
    expect(match.apply('guest', { type: 'move', point: { x: 1, y: 4 } })).toBeUndefined()
    const result = match.apply('guest', { type: 'reply', agree: true })!
    expect(result.context.manual).toHaveLength(0)
    expect(result.context.currentCamp).toBe(Camp.RED)
    match.apply('host', select)
    match.apply('host', advance)
    expect(match.apply('guest', { type: 'resign' })?.context.status).toBe(GameStatus.Finished)
    match.apply('guest', ready)
    const next = match.apply('host', ready)!
    expect(next.context.status).toBe(GameStatus.Playing)
    expect(next.context.manual).toHaveLength(0)
  })
})
