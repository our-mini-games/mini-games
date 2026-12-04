export const WIDTH = 6
export const DEPTH = 6
export const HEIGHT = 20

export interface Vector { x: number, y: number, z: number }
export type Axis = 'x' | 'y' | 'z'
export type Status = 'ready' | 'playing' | 'paused' | 'finished'
export interface Piece { kind: number, cells: Vector[], position: Vector }
export interface Game {
  board: number[]
  active: Piece | null
  next: number
  bag: number[]
  status: Status
  score: number
  cleared: number
  level: number
  locks: number
  lastCleared: number[]
}

export const SHAPES = [
  { name: '直条', cells: [[-1, 0, 0], [0, 0, 0], [1, 0, 0], [2, 0, 0]] },
  { name: '方形', cells: [[0, 0, 0], [1, 0, 0], [0, 0, 1], [1, 0, 1]] },
  { name: 'T 形', cells: [[-1, 0, 0], [0, 0, 0], [1, 0, 0], [0, 0, 1]] },
  { name: 'L 形', cells: [[-1, 0, 0], [0, 0, 0], [1, 0, 0], [1, 0, 1]] },
  { name: 'J 形', cells: [[-1, 0, 0], [0, 0, 0], [1, 0, 0], [-1, 0, 1]] },
  { name: 'S 形', cells: [[0, 0, 0], [1, 0, 0], [-1, 0, 1], [0, 0, 1]] },
  { name: 'Z 形', cells: [[-1, 0, 0], [0, 0, 0], [0, 0, 1], [1, 0, 1]] },
  { name: '立体拐角', cells: [[0, 0, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0]] }
]

export function index (x: number, y: number, z: number): number {
  return y * WIDTH * DEPTH + z * WIDTH + x
}

export function pieceCells (piece: Piece): Vector[] {
  return piece.cells.map(cell => ({
    x: cell.x + piece.position.x,
    y: cell.y + piece.position.y,
    z: cell.z + piece.position.z
  }))
}

function spawn (kind: number): Piece {
  const cells = SHAPES[kind].cells.map(([x, y, z]) => ({ x, y, z }))
  const xs = cells.map(cell => cell.x)
  const zs = cells.map(cell => cell.z)
  return {
    kind,
    cells,
    position: {
      x: Math.floor((WIDTH - (Math.max(...xs) - Math.min(...xs) + 1)) / 2) - Math.min(...xs),
      y: HEIGHT - 3,
      z: Math.floor((DEPTH - (Math.max(...zs) - Math.min(...zs) + 1)) / 2) - Math.min(...zs)
    }
  }
}

function shuffledBag (): number[] {
  const bag = SHAPES.map((_, i) => i)
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[bag[i], bag[j]] = [bag[j], bag[i]]
  }
  return bag
}

export function createGame (): Game {
  const bag = shuffledBag()
  return {
    board: Array(WIDTH * DEPTH * HEIGHT).fill(0),
    active: spawn(bag.pop()!),
    next: bag.pop()!,
    bag,
    status: 'playing',
    score: 0,
    cleared: 0,
    level: 1,
    locks: 0,
    lastCleared: []
  }
}

export function fits (board: number[], piece: Piece): boolean {
  return pieceCells(piece).every(({ x, y, z }) =>
    x >= 0 && x < WIDTH && z >= 0 && z < DEPTH && y >= 0 && y < HEIGHT &&
    board[index(x, y, z)] === 0
  )
}

export function viewVector (x: number, z: number, view: number): { x: number, z: number } {
  for (let i = 0; i < view; i++) [x, z] = [z, -x]
  return { x, z }
}

export function move (game: Game, dx: number, dz: number, view: number): Game {
  if (game.status !== 'playing') return game
  const offset = viewVector(dx, dz, view)
  const active = game.active!
  const piece = {
    ...active,
    position: { ...active.position, x: active.position.x + offset.x, z: active.position.z + offset.z }
  }
  return fits(game.board, piece) ? { ...game, active: piece } : game
}

export function rotate (game: Game, axis: Axis, direction: number): Game {
  if (game.status !== 'playing') return game
  const active = game.active!
  const cells = active.cells.map(({ x, y, z }) => {
    if (axis === 'x') return { x, y: -direction * z, z: direction * y }
    if (axis === 'y') return { x: direction * z, y, z: -direction * x }
    return { x: -direction * y, y: direction * x, z }
  })
  const piece = { ...active, cells }
  return fits(game.board, piece) ? { ...game, active: piece } : game
}

export function rotateInView (game: Game, key: string, view: number, direction: number): Game {
  if (key === 'e') return rotate(game, 'y', direction)
  const axis = key === 'q' ? viewVector(1, 0, view) : viewVector(0, 1, view)
  return axis.x !== 0
    ? rotate(game, 'x', direction * axis.x)
    : rotate(game, 'z', direction * axis.z)
}

export function landingPiece (board: number[], active: Piece): Piece {
  let piece = active
  for (;;) {
    const lower = { ...piece, position: { ...piece.position, y: piece.position.y - 1 } }
    if (!fits(board, lower)) return piece
    piece = lower
  }
}

function lock (game: Game): Game {
  const board = [...game.board]
  const active = game.active!
  for (const { x, y, z } of pieceCells(active)) board[index(x, y, z)] = active.kind + 1
  const full: number[] = []
  for (let y = 0; y < HEIGHT; y++) {
    if (board.slice(y * WIDTH * DEPTH, (y + 1) * WIDTH * DEPTH).every(cell => cell !== 0)) full.push(y)
  }
  const compacted = Array<number>(WIDTH * DEPTH * HEIGHT).fill(0)
  let destination = 0
  for (let y = 0; y < HEIGHT; y++) {
    if (full.includes(y)) continue
    for (let z = 0; z < DEPTH; z++) {
      for (let x = 0; x < WIDTH; x++) compacted[index(x, destination, z)] = board[index(x, y, z)]
    }
    destination++
  }
  const bag = game.bag.length > 0 ? [...game.bag] : shuffledBag()
  const nextActive = spawn(game.next)
  const status = fits(compacted, nextActive) ? 'playing' : 'finished'
  const cleared = game.cleared + full.length
  return {
    ...game,
    board: compacted,
    active: status === 'playing' ? nextActive : null,
    next: bag.pop()!,
    bag,
    status,
    cleared,
    level: 1 + Math.floor(cleared / 5),
    score: game.score + 100 * full.length * full.length * game.level,
    locks: game.locks + 1,
    lastCleared: full
  }
}

export function step (game: Game, accelerated: boolean): Game {
  if (game.status !== 'playing') return game
  const active = game.active!
  const lower = { ...active, position: { ...active.position, y: active.position.y - 1 } }
  return fits(game.board, lower)
    ? { ...game, active: lower, score: game.score + (accelerated ? 1 : 0) }
    : lock(game)
}

export function hardDrop (game: Game): Game {
  if (game.status !== 'playing') return game
  const active = landingPiece(game.board, game.active!)
  const distance = game.active!.position.y - active.position.y
  return lock({ ...game, active, score: game.score + distance * 2 })
}
