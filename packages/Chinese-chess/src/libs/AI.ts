import { Camp, defaultAllowPoints, getAllowPoints, isKingWillDie, mockMove, switchCamp, type ChessPiece, type GameContext } from 'chinese-chess-service'

type ChessPieceValue = ChessPiece['value']
type Point = ChessPiece['coord']

// 棋子基础价值
const PIECE_VALUES: Record<ChessPieceValue, number> = {
  11: 10000, // 帅
  12: 600, // 车
  13: 270, // 马
  14: 285, // 炮
  15: 120, // 相
  16: 120, // 仕
  17: 30, // 兵
  21: 10000, // 将
  22: 600, // 車
  23: 270, // 馬
  24: 285, // 砲
  25: 120, // 象
  26: 120, // 士
  27: 30 // 卒
}

// 棋子位置价值表 (红方视角, 索引 [y-1][x-1])
// 黑方使用镜像翻转
const POSITION_TABLES: Record<number, number[][]> = {
  // 帅/将 - 靠近九宫中心
  11: [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 1, 15, 1, 0, 0, 0, 0],
    [0, 0, 0, 5, 20, 5, 0, 0, 0, 0],
    [0, 0, 0, 10, 25, 10, 0, 0, 0, 0]
  ],
  // 车 - 中路和肋道
  12: [
    [6, 8, 8, 14, 16, 14, 8, 8, 6, 6],
    [6, 10, 10, 16, 18, 16, 10, 10, 6, 6],
    [6, 10, 12, 14, 16, 14, 12, 10, 6, 6],
    [8, 12, 14, 16, 16, 16, 14, 12, 8, 8],
    [10, 12, 14, 16, 18, 16, 14, 12, 10, 10],
    [10, 12, 14, 16, 18, 16, 14, 12, 10, 10],
    [8, 12, 14, 16, 16, 16, 14, 12, 8, 8],
    [6, 10, 12, 14, 16, 14, 12, 10, 6, 6],
    [4, 8, 8, 12, 14, 12, 8, 8, 4, 4],
    [2, 6, 6, 10, 12, 10, 6, 6, 2, 2]
  ],
  // 马 - 中心和前排
  13: [
    [0, 2, 4, 4, 0, 4, 4, 2, 0, 0],
    [2, 8, 12, 12, 10, 12, 12, 8, 2, 0],
    [4, 10, 14, 16, 14, 16, 14, 10, 4, 0],
    [6, 14, 18, 20, 20, 20, 18, 14, 6, 0],
    [8, 16, 20, 22, 22, 22, 20, 16, 8, 0],
    [8, 16, 20, 22, 22, 22, 20, 16, 8, 0],
    [6, 14, 18, 20, 20, 20, 18, 14, 6, 0],
    [4, 10, 14, 16, 14, 16, 14, 10, 4, 0],
    [2, 6, 10, 10, 10, 10, 10, 6, 2, 0],
    [0, 2, 4, 4, 0, 4, 4, 2, 0, 0]
  ],
  // 炮 - 中路有价值
  14: [
    [6, 6, 6, 8, 10, 8, 6, 6, 6, 6],
    [6, 8, 8, 10, 12, 10, 8, 8, 6, 6],
    [4, 6, 8, 10, 12, 10, 8, 6, 4, 4],
    [4, 6, 8, 10, 12, 10, 8, 6, 4, 4],
    [4, 6, 8, 10, 12, 10, 8, 6, 4, 4],
    [2, 4, 6, 8, 10, 8, 6, 4, 2, 2],
    [0, 2, 4, 6, 8, 6, 4, 2, 0, 0],
    [0, 0, 2, 4, 6, 4, 2, 0, 0, 0],
    [0, 0, 0, 2, 4, 2, 0, 0, 0, 0],
    [0, 0, 0, 0, 2, 0, 0, 0, 0, 0]
  ],
  // 相/象 - 不能过河，保护九宫
  15: [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 10, 0, 0, 0, 10, 0, 0, 0],
    [0, 0, 0, 0, 15, 0, 0, 0, 0, 0],
    [8, 0, 0, 0, 0, 0, 0, 0, 8, 0],
    [0, 0, 0, 0, 15, 0, 0, 0, 0, 0],
    [0, 0, 10, 0, 0, 0, 10, 0, 0, 0]
  ],
  // 仕/士 - 保护将/帅
  16: [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 10, 0, 10, 0, 0, 0, 0],
    [0, 0, 0, 0, 20, 0, 0, 0, 0, 0],
    [0, 0, 0, 10, 0, 10, 0, 0, 0, 0]
  ],
  // 兵/卒 - 过河后价值大增
  17: [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [10, 10, 15, 20, 25, 20, 15, 10, 10, 0],
    [10, 15, 20, 25, 30, 25, 20, 15, 10, 0],
    [10, 15, 20, 25, 30, 25, 20, 15, 10, 0],
    [5, 10, 15, 20, 25, 20, 15, 10, 5, 0],
    [0, 0, 5, 10, 15, 10, 5, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  ]
}

export interface Move {
  from: Point
  to: Point
  piece: ChessPiece
  captured?: ChessPiece
}

export type AIDifficulty = 'easy' | 'medium' | 'hard'
export type Position = Pick<GameContext, 'chessPieces' | 'currentCamp'>
export interface SearchRequest extends Position {
  difficulty: AIDifficulty
}

const LIMITS = {
  easy: { depth: 1, extra: 0, time: 500 },
  medium: { depth: 4, extra: 4, time: 2000 },
  hard: { depth: 6, extra: 8, time: 4000 }
}
const MATE = 100000

function positionValue (piece: ChessPiece, point: Point): number {
  const row = piece.camp === Camp.RED ? point.y - 1 : 10 - point.y
  return POSITION_TABLES[10 + piece.value % 10][row][point.x - 1]
}

interface Entry {
  depth: number
  score: number
  bound: 'exact' | 'lower' | 'upper'
  best: string
}

function moveKey ({ from, to }: Move): string {
  return String.fromCharCode(from.y * 10 + from.x, to.y * 10 + to.x)
}

function indexBoard (pieces: ChessPiece[]): ChessPiece[] {
  const board: ChessPiece[] = []
  for (const piece of pieces) board[piece.coord.y * 10 + piece.coord.x] = piece
  return board
}

// 计算控制格时保留己方子所在的格，以便区分有根子和无根子。
// 真正落子前仍由规则引擎判定将帅安全。
function controlledPoints (piece: ChessPiece, board: ChessPiece[]): Point[] {
  const { x, y } = piece.coord
  const kind = piece.value % 10
  if (kind === 2 || kind === 4) {
    const points: Point[] = []
    for (const step of [-10, 10, -1, 1]) {
      let screen = false
      for (let square = y * 10 + x + step; square >= 11 && square <= 109 && square % 10 !== 0; square += step) {
        const occupied = board[square]
        if (!screen && kind === 4 && occupied) {
          screen = true
          continue
        }
        if (!screen || occupied) points.push({ x: square % 10, y: Math.floor(square / 10) })
        if (occupied) break
      }
    }
    return points
  }

  return defaultAllowPoints[piece.value](piece.coord).filter(point => {
    if (point.x < 1 || point.x > 9 || point.y < 1 || point.y > 10) return false
    if (kind !== 3 && kind !== 5) return true
    // 马腿和象眼都在两个坐标差分别向零取半的位置。
    const legX = x + Math.trunc((point.x - x) / 2)
    const legY = y + Math.trunc((point.y - y) / 2)
    return !board[legY * 10 + legX]
  })
}

export class ChessAI {
  private readonly table = new Map<string, Entry>()
  private deadline = 0
  private timedOut = false
  private readonly limits: typeof LIMITS[AIDifficulty]
  completedDepth = 0
  nodeCount = 0

  constructor (difficulty: AIDifficulty = 'medium', private readonly aiCamp = Camp.BLACK) {
    this.limits = LIMITS[difficulty]
  }

  getBestMove ({ chessPieces, currentCamp }: Position): Move | null {
    if (currentCamp !== this.aiCamp) return null
    this.table.clear()
    this.completedDepth = 0
    this.nodeCount = 0
    this.timedOut = false
    this.deadline = performance.now() + this.limits.time

    const moves: Move[] = []
    for (const piece of chessPieces) {
      if (piece.camp !== currentCamp) continue
      for (const to of getAllowPoints(piece, chessPieces)) {
        const captured = chessPieces.find(p => p.coord.x === to.x && p.coord.y === to.y)
        moves.push({ piece, from: piece.coord, to, captured })
      }
    }
    if (moves.length < 2) return moves[0] ?? null
    if (this.limits.depth === 1) {
      const ranked = moves.map(move => ({
        move,
        score: this.scoreMove(chessPieces, move, 1, -Infinity, Infinity, 0)
      })).sort((a, b) => b.score - a.score)
      this.completedDepth = 1
      const choices = ranked.slice(0, 3).filter(item => item.score >= ranked[0].score - 50)
      return choices[Math.floor(Math.random() * choices.length)].move
    }
    this.order(moves)
    let best = moves[0]
    for (let depth = 1; depth <= this.limits.depth; depth++) {
      let candidate = best
      let alpha = -Infinity
      for (const move of moves) {
        const score = this.scoreMove(chessPieces, move, depth, alpha, Infinity, 0, alpha > -Infinity)
        if (this.timedOut) return best
        if (score > alpha) {
          alpha = score
          candidate = move
        }
      }
      this.completedDepth = depth
      best = candidate
      if (Math.abs(alpha) > MATE - 100) break
      this.order(moves, moveKey(best))
    }
    return best
  }

  private order (moves: Move[], preferred?: string): void {
    const priority = (move: Move): number => {
      if (preferred && moveKey(move) === preferred) return Infinity
      if (move.captured) return 10000 + 16 * PIECE_VALUES[move.captured.value] - PIECE_VALUES[move.piece.value]
      return positionValue(move.piece, move.to) - positionValue(move.piece, move.from)
    }
    moves.sort((a, b) => priority(b) - priority(a))
  }

  private scoreMove (pieces: ChessPiece[], move: Move, depth: number, alpha: number, beta: number, ply: number, probe = false): number {
    // 仅替换移动子的坐标和被吃子，不修改输入局面或规则引擎共享的初始坐标。
    const next = move.captured ? pieces.filter(p => p !== move.captured) : pieces.slice()
    next[next.indexOf(move.piece)] = { ...move.piece, coord: move.to }
    const opponent = switchCamp(move.piece.camp)
    // 主变搜索：后续走法先试探能否超过当前最佳分，只有落在窗口内才需完整重搜。
    if (probe && depth > 1 && alpha + 1 < beta) {
      const score = -this.search(next, opponent, depth - 1, -alpha - 1, -alpha, ply + 1)
      if (this.timedOut || score <= alpha || score >= beta) return score
    }
    return -this.search(next, opponent, depth - 1, -beta, -alpha, ply + 1)
  }

  private search (pieces: ChessPiece[], camp: Camp, depth: number, alpha: number, beta: number, ply: number): number {
    this.nodeCount++
    if (performance.now() >= this.deadline) {
      this.timedOut = true
      return 0
    }

    const board = indexBoard(pieces)
    // 静态搜索只延伸吃子；被将时必须考虑所有应将手段。
    const quietSearch = depth <= 0 && !isKingWillDie(
      pieces.find(p => p.camp === camp && p.value % 10 === 1)!, pieces
    )
    const originalAlpha = alpha
    let best = -Infinity
    if (quietSearch || depth <= -this.limits.extra) {
      best = this.evaluateBoard(pieces, camp, board, ply)
      if (depth <= -this.limits.extra || best >= beta) return best
      alpha = Math.max(alpha, best)
    }

    // 同一搜索内棋子顺序固定。包含行棋方和步数，避免复用不同距离的将杀分数。
    let key = ''
    let cached: Entry | undefined
    if (depth > 0) {
      key = camp + String.fromCharCode(ply)
      for (const piece of pieces) key += String.fromCharCode(piece.value, piece.coord.y * 10 + piece.coord.x)
      cached = this.table.get(key)
      if (cached && cached.depth >= depth) {
        if (cached.bound === 'exact' || (cached.bound === 'lower' && cached.score >= beta) ||
          (cached.bound === 'upper' && cached.score <= alpha)) return cached.score
      }
    }

    const moves: Move[] = []
    for (const piece of pieces) {
      if (piece.camp !== camp) continue
      for (const to of controlledPoints(piece, board)) {
        const captured = board[to.y * 10 + to.x]
        if (captured?.camp === camp || (quietSearch && !captured)) continue
        moves.push({ piece, from: piece.coord, to, captured })
      }
    }
    this.order(moves, cached?.best)
    let bestMove = ''
    for (const move of moves) {
      if (mockMove(move.piece, move.to, pieces) === 'not-allow') continue
      const score = this.scoreMove(pieces, move, depth, alpha, beta, ply, bestMove !== '')
      if (this.timedOut) return 0
      if (score > best) {
        best = score
        bestMove = moveKey(move)
      }
      alpha = Math.max(alpha, best)
      if (alpha >= beta) break
    }

    if (best === -Infinity) return -MATE + ply
    if (depth > 0) {
      const bound = best <= originalAlpha ? 'upper' : best >= beta ? 'lower' : 'exact'
      this.table.set(key, { depth, score: best, best: bestMove, bound })
    }
    return best
  }

  evaluateBoard (pieces: ChessPiece[], camp: Camp, board = indexBoard(pieces), ply = 0): number {
    const controls = { red: new Uint8Array(110), black: new Uint8Array(110) }
    let score = 0
    let hasMove = false
    for (const piece of pieces) {
      const points = controlledPoints(piece, board)
      let mobility = 0
      for (const point of points) {
        const square = point.y * 10 + point.x
        controls[piece.camp][square]++
        if (board[square]?.camp === piece.camp) continue
        mobility++
        if (!hasMove && piece.camp === camp) {
          hasMove = mockMove(piece, point, pieces) !== 'not-allow'
        }
      }
      const kind = piece.value % 10
      const activity = kind === 2 || kind === 3 ? mobility * 2 : 0
      const value = PIECE_VALUES[piece.value] + positionValue(piece, piece.coord) + activity
      score += piece.camp === camp ? value : -value
    }

    for (const piece of pieces) {
      const square = piece.coord.y * 10 + piece.coord.x
      const enemy = controls[switchCamp(piece.camp)]
      const sign = piece.camp === camp ? 1 : -1
      if (piece.value % 10 === 1) {
        for (const offset of [-1, 1, -10, 10]) {
          if (enemy[square + offset]) score -= sign * 12
        }
      } else if (enemy[square]) {
        const defended = controls[piece.camp][square] > 0
        score -= sign * Math.round(PIECE_VALUES[piece.value] / (defended ? 40 : 8))
      }
    }
    // 中国象棋中无子可动也判负，包括刚好到达搜索深度的局面。
    return hasMove ? score : -MATE + ply
  }
}
