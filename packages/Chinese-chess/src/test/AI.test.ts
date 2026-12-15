import { afterEach, describe, expect, test, vi } from 'vitest'
import { Camp, ChessPiece, getAllowPoints, initChessPieces, isCheckMate } from 'chinese-chess-service'
import { ChessAI } from '@/libs/AI.js'

function piece (value: ChessPiece['value'], x: number, y: number) {
  return ChessPiece.move(new ChessPiece(value), x, y)
}

const kings = () => [piece(21, 5, 1), piece(11, 4, 10)]

describe('单机象棋', () => {
  afterEach(() => { vi.restoreAllMocks() })

  test('超时只采用已完整搜索的结果，开局不盲目打马', () => {
    const chessPieces = initChessPieces()
    const pawn = chessPieces.find(p => p.coord.x === 1 && p.coord.y === 7)!
    ChessPiece.move(pawn, 1, 6)
    const ai = new ChessAI('medium')
    let remaining = 0
    vi.spyOn(performance, 'now').mockImplementation(() => {
      if (ai.completedDepth < 1 || remaining-- > 0) return 0
      return 3000
    })
    const position = { chessPieces, currentCamp: Camp.BLACK }
    const first = ai.getBestMove(position)!
    expect(ai.completedDepth).toBe(1)
    expect(first.captured).toBeUndefined()
    remaining = 30
    expect(ai.getBestMove(position)).toEqual(first)
    expect(ai.completedDepth).toBe(1)
  })

  test('无合法走法或尚未轮到电脑时不走棋', () => {
    const ai = new ChessAI()
    expect(ai.getBestMove({ chessPieces: initChessPieces(), currentCamp: Camp.RED })).toBeNull()
    const chessPieces = [...kings(), piece(12, 1, 1), piece(12, 2, 2)]
    expect(ai.getBestMove({ chessPieces, currentCamp: Camp.BLACK })).toBeNull()
  })

  test('镜像局面双方的子力和位置得分相等', () => {
    const board = [piece(21, 5, 1), piece(11, 5, 10), piece(23, 5, 6), piece(13, 5, 5)]
    const ai = new ChessAI()
    expect(ai.evaluateBoard(board, Camp.BLACK)).toBe(0)
    expect(ai.evaluateBoard(initChessPieces(), Camp.BLACK)).toBe(0)
  })

  test('优先将死，不贪吃另一侧的车', () => {
    const chessPieces = [piece(21, 4, 1), piece(11, 5, 10), piece(22, 1, 9), piece(22, 2, 8), piece(12, 1, 4)]
    const ai = new ChessAI('medium')
    const move = ai.getBestMove({ chessPieces, currentCamp: Camp.BLACK })!
    const moved = chessPieces.find(p => p.coord.x === move.from.x && p.coord.y === move.from.y)!
    ChessPiece.move(moved, move.to)
    expect(isCheckMate(Camp.BLACK, chessPieces)).toBe(true)
  })

  test('被将时必须应将', () => {
    const chessPieces = [...kings(), piece(12, 5, 5), piece(22, 2, 2), piece(14, 2, 7)]
    const move = new ChessAI('easy').getBestMove({ chessPieces, currentCamp: Camp.BLACK })!
    expect(getAllowPoints(move.piece, chessPieces)).toContainEqual(move.to)
    expect(move.to).not.toEqual({ x: 2, y: 7 })
  })

  test('不拿车换有保护的兵，搜索不改变实战棋盘', () => {
    const chessPieces = [...kings(), piece(22, 1, 2), piece(17, 1, 7), piece(12, 1, 10)]
    const original = structuredClone(chessPieces)
    const move = new ChessAI('medium').getBestMove({ chessPieces, currentCamp: Camp.BLACK })!
    expect(move.to).not.toEqual({ x: 1, y: 7 })
    expect(chessPieces).toEqual(original)
  })
})
