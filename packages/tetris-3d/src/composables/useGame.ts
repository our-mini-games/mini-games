import { createGame, hardDrop, move, rotateInView, step } from '../lib/game.js'
import type { Game } from '../lib/game.js'
import type { Ref, ShallowRef } from 'vue'

export default function useGame (): {
  game: ShallowRef<Game>
  view: Ref<number>
  layer: Ref<number>
  helpOpen: Ref<boolean>
  start: () => void
  togglePause: () => void
  changeView: (direction: number) => void
  openHelp: () => void
} {
  const game = shallowRef<Game>({ ...createGame(), status: 'ready' })
  const view = ref(0)
  const layer = ref(1)
  const helpOpen = ref(false)
  const accelerated = ref(false)
  const interval = computed(() => accelerated.value ? 45 : Math.max(120, 900 - (game.value.level - 1) * 75))
  let fallTimer: ReturnType<typeof setTimeout>

  function scheduleFall (): void {
    clearTimeout(fallTimer)
    if (game.value.status !== 'playing') return
    fallTimer = setTimeout(() => {
      game.value = step(game.value, accelerated.value)
      scheduleFall()
    }, interval.value)
  }

  watch([() => game.value.status, interval], scheduleFall)

  function start (): void {
    accelerated.value = false
    view.value = 0
    layer.value = 1
    helpOpen.value = false
    game.value = createGame()
    scheduleFall()
  }

  function togglePause (): void {
    const status = game.value.status
    if (status !== 'playing' && status !== 'paused') return
    accelerated.value = false
    game.value = { ...game.value, status: status === 'playing' ? 'paused' : 'playing' }
  }

  function changeView (direction: number): void {
    view.value = (view.value + direction + 4) % 4
  }

  function changeLayer (direction: number): void {
    layer.value = Math.max(1, Math.min(20, layer.value + direction))
  }

  function openHelp (): void {
    if (game.value.status === 'playing') togglePause()
    helpOpen.value = true
  }

  function pauseOnLeave (): void {
    accelerated.value = false
    if (game.value.status === 'playing') game.value = { ...game.value, status: 'paused' }
  }

  function keydown (event: KeyboardEvent): void {
    const target = event.target as HTMLElement
    if (event.ctrlKey || event.metaKey || event.altKey || target.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName) || helpOpen.value) return
    const key = event.key.toLowerCase()
    const keys = ['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'q', 'w', 'e', 'a', 'd', 's', ' ', 'p', '[', ']']
    if (!keys.includes(key)) return
    if (key === ' ' && target.closest('button') !== null) return
    event.preventDefault()
    if (key === 'p' && !event.repeat) togglePause()
    if (key === 'a' && !event.repeat) changeView(-1)
    if (key === 'd' && !event.repeat) changeView(1)
    if (key === '[') changeLayer(-1)
    if (key === ']') changeLayer(1)
    if (game.value.status !== 'playing') return
    if (key === 'arrowleft') game.value = move(game.value, -1, 0, view.value)
    if (key === 'arrowright') game.value = move(game.value, 1, 0, view.value)
    if (key === 'arrowup') game.value = move(game.value, 0, -1, view.value)
    if (key === 'arrowdown') game.value = move(game.value, 0, 1, view.value)
    if (['q', 'w', 'e'].includes(key) && !event.repeat) game.value = rotateInView(game.value, key, view.value, event.shiftKey ? -1 : 1)
    if (key === ' ' && !event.repeat) game.value = hardDrop(game.value)
    if (key === 's' && !event.repeat) {
      accelerated.value = true
      game.value = step(game.value, true)
    }
  }

  function keyup (event: KeyboardEvent): void {
    if (event.key.toLowerCase() === 's') accelerated.value = false
  }

  function visibilityChange (): void {
    if (document.hidden) pauseOnLeave()
  }

  onMounted(() => {
    window.addEventListener('keydown', keydown)
    window.addEventListener('keyup', keyup)
    window.addEventListener('blur', pauseOnLeave)
    document.addEventListener('visibilitychange', visibilityChange)
  })

  onUnmounted(() => {
    clearTimeout(fallTimer)
    window.removeEventListener('keydown', keydown)
    window.removeEventListener('keyup', keyup)
    window.removeEventListener('blur', pauseOnLeave)
    document.removeEventListener('visibilitychange', visibilityChange)
  })

  return { game, view, layer, helpOpen, start, togglePause, changeView, openHelp }
}
