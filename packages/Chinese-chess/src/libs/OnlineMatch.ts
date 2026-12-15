import { Camp, createServer, GameStatus, type GameContext } from 'chinese-chess-service'

export type Role = 'host' | 'guest'
export type Request = 'undo' | 'swap'
export type Action =
  | { type: 'ready', firstCamp: Camp }
  | { type: 'move', point: { x: number, y: number } }
  | { type: 'request', kind: Request }
  | { type: 'reply', agree: boolean }
  | { type: 'resign' }

export interface Snapshot {
  context: GameContext
  pending: { from: Role, kind: Request } | null
}

export function createMatch (host: string, guest: string) {
  const server = createServer()
  const players = {
    host: { id: 'host', nickname: host, firstCamp: Camp.RED, isReady: false },
    guest: { id: 'guest', nickname: guest, firstCamp: Camp.RED, isReady: false }
  }
  server.join(players.host)
  server.join(players.guest)
  const { context } = server
  let pending: Snapshot['pending'] = null

  function snapshot (): Snapshot {
    // The renderer consumes messages. Keep its queue separate from the engine.
    const state = structuredClone({ context, pending })
    context.message = []
    return state
  }

  function apply (role: Role, action: Action): Snapshot | undefined {
    const player = players[role]
    const playing = context.status === GameStatus.Playing
    const turn = context.players![context.currentCamp]!.id === role
    if (pending && action.type !== 'reply') return

    switch (action.type) {
      case 'ready':
        if (playing) return
        server.readyOrCancelReady(player, !player.isReady, action.firstCamp)
        if (players.host.isReady && players.guest.isReady) server.restart()
        break
      case 'move':
        if (!playing || !turn) return
        server.moveOrSelect(player, action.point)
        break
      case 'resign':
        if (!playing) return
        server.giveUp(player)
        break
      case 'request':
        if (action.kind === 'undo' ? !playing || turn || !context.manual.length : playing) return
        pending = { from: role, kind: action.kind }
        break
      case 'reply':
        if (!pending || pending.from === role) return
        if (!action.agree) {
          context.message = [{ type: 'tips', content: '申请已拒绝' }]
        } else if (pending.kind === 'swap') {
          server.exchangePlayersCamp()
        } else {
          server.undo(context.manual.at(-1)!.camp)
          context.message = [{ type: 'tips', content: '已悔棋' }]
        }
        pending = null
        break
      default:
        return
    }
    return snapshot()
  }

  return { snapshot, apply }
}
