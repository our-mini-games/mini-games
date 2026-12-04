import { describe, expect, it } from 'vitest'
import { createGame, DEPTH, HEIGHT, WIDTH, fits, hardDrop, index, landingPiece, move, pieceCells, rotate, rotateInView, SHAPES, step, viewVector } from './game.js'
import type { Axis, Game } from './game.js'

function fixedGame (kind: number): Game {
  const game = createGame()
  game.active = {
    kind,
    cells: SHAPES[kind].cells.map(([x, y, z]) => ({ x, y, z })),
    position: { x: 2, y: 10, z: 2 }
  }
  return game
}

describe('三维规则', () => {
  it('八种四格块完整出现在一袋中，出生位置均可放置', () => {
    const game = createGame()
    expect(new Set([game.active!.kind, game.next, ...game.bag]).size).toBe(8)
    expect(fits(game.board, game.active!)).toBe(true)
    for (const shape of SHAPES) expect(shape.cells).toHaveLength(4)
  })

  for (const axis of ['x', 'y', 'z'] as Axis[]) {
    it(`${axis} 轴连续四次旋转恢复每种块的原姿态`, () => {
      for (let kind = 0; kind < SHAPES.length; kind++) {
        let game = fixedGame(kind)
        const original = pieceCells(game.active!)
        for (let turn = 0; turn < 4; turn++) game = rotate(game, axis, 1)
        expect(pieceCells(game.active!)).toEqual(original)
        expect(pieceCells(rotate(rotate(game, axis, 1), axis, -1).active!)).toEqual(original)
      }
    })
  }

  it('越界、碰撞时保留原位置和姿态', () => {
    const game = fixedGame(0)
    game.active!.position = { x: 1, y: 0, z: 0 }
    expect(move(game, -1, 0, 0)).toBe(game)
    expect(rotate(game, 'z', 1)).toBe(game)
    game.board[index(4, 0, 0)] = 1
    expect(move(game, 1, 0, 0)).toBe(game)
    expect(fits(game.board, { ...game.active!, position: { x: 2, y: HEIGHT, z: 2 } })).toBe(false)
  })

  it('落点停在首次碰撞上方，不穿入底部空洞', () => {
    const game = fixedGame(0)
    game.active!.position = { x: 1, y: 10, z: 0 }
    game.board[index(0, 5, 0)] = 1
    expect(landingPiece(game.board, game.active!).position.y).toBe(6)
    const result = hardDrop(game)
    for (let x = 0; x < 4; x++) expect(result.board[index(x, 6, 0)]).toBe(1)
    expect(result.board[index(0, 0, 0)]).toBe(0)
  })

  it('填满一个水平层后消除、计分、生成下一块', () => {
    const game = fixedGame(0)
    game.active!.position = { x: 1, y: 10, z: 0 }
    for (let z = 0; z < DEPTH; z++) {
      for (let x = 0; x < WIDTH; x++) game.board[index(x, 0, z)] = z === 0 && x < 4 ? 0 : 2
    }
    const next = game.next
    const result = hardDrop(game)
    expect(result.cleared).toBe(1)
    expect(result.score).toBe(120)
    expect(result.board.every(cell => cell === 0)).toBe(true)
    expect(result.active!.kind).toBe(next)
    expect(result.locks).toBe(1)
    expect(result.lastCleared).toEqual([0])
  })

  it('同时消除两层，上方整体下移并保留空洞', () => {
    let game = fixedGame(1)
    game = rotate(game, 'x', 1)
    game.active!.position = { x: 0, y: 10, z: 0 }
    for (let y = 0; y < 2; y++) {
      for (let z = 0; z < DEPTH; z++) {
        for (let x = 0; x < WIDTH; x++) game.board[index(x, y, z)] = z === 0 && x < 2 ? 0 : 3
      }
    }
    game.board[index(5, 3, 5)] = 6
    const result = hardDrop(game)
    expect(result.lastCleared).toEqual([0, 1])
    expect(result.board[index(5, 1, 5)]).toBe(6)
    expect(result.board[index(5, 0, 5)]).toBe(0)
    expect(result.cleared).toBe(2)
  })

  it('累计消除五层后升级', () => {
    const game = fixedGame(0)
    game.cleared = 4
    game.active!.position = { x: 1, y: 10, z: 0 }
    for (let z = 0; z < DEPTH; z++) {
      for (let x = 0; x < WIDTH; x++) game.board[index(x, 0, z)] = z === 0 && x < 4 ? 0 : 2
    }
    expect(hardDrop(game).level).toBe(2)
  })

  it('下一块出生区域被占用时结束，暂停和结束时不响应落底', () => {
    const game = fixedGame(1)
    game.active!.position = { x: 0, y: 0, z: 0 }
    game.next = 0
    game.board[index(1, 17, 2)] = 1
    const result = hardDrop(game)
    expect(result.status).toBe('finished')
    expect(result.active).toBeNull()
    expect(hardDrop(result)).toBe(result)
    game.status = 'paused'
    expect(step(game, true)).toBe(game)
    expect(hardDrop(game)).toBe(game)
  })

  it('四个视角的移动轴和三轴旋转映射一致', () => {
    const expected = [{ x: 1, z: 0 }, { x: 0, z: -1 }, { x: -1, z: 0 }, { x: 0, z: 1 }]
    for (let view = 0; view < 4; view++) {
      const actual = viewVector(1, 0, view)
      expect(actual.x).toBeCloseTo(expected[view].x)
      expect(actual.z).toBeCloseTo(expected[view].z)
    }
    const game = fixedGame(7)
    expect(rotateInView(game, 'q', 1, 1)).toEqual(rotate(game, 'z', -1))
    expect(rotateInView(game, 'w', 1, 1)).toEqual(rotate(game, 'x', 1))
    expect(rotateInView(game, 'e', 3, -1)).toEqual(rotate(game, 'y', -1))
  })
})
