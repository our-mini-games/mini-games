import { getAllowPoints, getPieceByPoint, isSameCoord, type ChessPiece, type GameContext } from 'chinese-chess-service'

type Point = ChessPiece['coord']

// 规则库左上角为 (1, 1)，UCI 左下角为 a0。
function square ({ x, y }: Point): string {
  return String.fromCharCode(96 + x) + String(10 - y)
}

export function encodeMove (from: Point, to: Point): string {
  return square(from) + square(to)
}

export function decodeMove (move: string, { chessPieces, currentCamp }: Pick<GameContext, 'chessPieces' | 'currentCamp'>) {
  if (!/^[a-i][0-9][a-i][0-9]$/.test(move)) throw new Error('引擎返回的走法格式错误')
  const point = (offset: number) => ({ x: move.charCodeAt(offset) - 96, y: 10 - Number(move[offset + 1]) })
  const from = point(0)
  const to = point(2)
  const piece = getPieceByPoint(from, chessPieces)
  if (piece?.camp !== currentCamp || !getAllowPoints(piece, chessPieces).some(p => isSameCoord(p, to))) {
    throw new Error('引擎走法与当前局面不符')
  }
  return { from, to }
}
