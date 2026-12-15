<template>
  <div class="match offline-game">
    <header class="match-header">
      <button @click="handleBack"><LeftOutlined /> 退出</button>
      <h1>
        <button @click="openSettings">{{ gameMode === 'pve' ? '人机对战' : '同屏双人' }} <DownOutlined /></button>
      </h1>
      <span>{{ manual.length }} 手</span>
    </header>

    <div class="table">
      <camp-seat
        class="opponent"
        :camp="Camp.BLACK"
        :name="gameMode === 'pve' ? '电脑' : '黑方'"
        :detail="gameMode === 'pve' ? levels[difficulty] : ''"
        :active="turn === Camp.BLACK"
        :status="engineFailed ? '引擎不可用' : aiThinking ? thinkingStatus : turn === Camp.BLACK ? '黑方走棋' : ''"
      />
      <div class="board-space"><div ref="offlineMainRef" class="board"></div></div>
      <camp-seat
        class="self"
        :camp="Camp.RED"
        :name="gameMode === 'pve' ? '我' : '红方'"
        :active="turn === Camp.RED"
        :status="turn === Camp.RED ? (gameMode === 'pve' ? '轮到你了' : '红方走棋') : !turn ? '对局结束' : ''"
      />
    </div>

    <aside class="match-side">
      <h2>棋谱</h2>
      <game-aside-manual />
    </aside>
    <footer class="actions">
      <button class="compact-only" @click="manualDrawerVisible = true"><ProfileOutlined />棋谱</button>
      <button v-if="engineFailed" @click="continueHard">用困难继续</button>
      <button @click="handleRestart"><ReloadOutlined />重新开始</button>
      <button @click="openSettings"><SettingOutlined />对局设置</button>
    </footer>

    <drawer v-model:open="manualDrawerVisible" title="棋谱"><game-aside-manual /></drawer>
    <drawer v-model:open="settingsOpen" title="对局设置">
      <div class="options">
        <button :aria-pressed="nextMode === 'pvp'" @click="nextMode = 'pvp'">同屏双人</button>
        <button :aria-pressed="nextMode === 'pve'" @click="nextMode = 'pve'">人机对战</button>
      </div>
      <template v-if="nextMode === 'pve'">
        <h3>电脑难度</h3>
        <div class="options">
          <button v-for="(label, key) in levels" :key="key" :aria-pressed="nextLevel === key" @click="nextLevel = key">
            {{ label }}
          </button>
        </div>
        <p v-if="nextLevel === 'master'">
          皮卡鱼首次加载约 13 MB。<a :href="notice" target="_blank" rel="noopener">源码与许可</a>
        </p>
      </template>
      <button class="ink-button" :disabled="preparing" @click="applySettings">
        {{ preparing ? '准备中…' : settingsChanged && manual.length ? '重新开局' : '完成' }}
      </button>
    </drawer>
  </div>
</template>

<script setup lang="ts">
import { GameMode } from '@/definitions/index.js'
import { message } from 'ant-design-vue'
import { Camp, createServer, createGameInterface, GameContext, GameStatus, switchCamp } from 'chinese-chess-service'
import { decodeMove, encodeMove } from '@/libs/XiangqiNotation.js'
import type { loadPikafish } from '@/libs/PikafishEngine.js'
import type { Move, SearchRequest } from '@/libs/AI.js'
import ChessWorker from '@/libs/ai.worker.ts?worker'

import useBoardSize from '@/composables/useBoardSize.js'
import GameAsideManual from './OnlineGame/GameAsideManual.vue'
import Drawer from '@/components/Drawer.vue'

const props = defineProps<{ againstComputer: boolean, master: boolean }>()
const emits = defineEmits<(e: 'update:mode', mode: GameMode | null) => void>()

const resources = inject('resources', ref<any>({}))
const offlineMainRef = ref<HTMLElement | null>(null)
const manualDrawerVisible = ref(false)
const settingsOpen = ref(false)
const levels = { easy: '简单', medium: '中等', hard: '困难', master: '大师' }
const notice = import.meta.env.BASE_URL + 'engine/NOTICE.txt'
const preparing = ref(false)
const thinkingStatus = ref('思考中…')
const engineFailed = ref(false)
const moves: string[] = []
let session: AbortController | undefined
let engine: Awaited<ReturnType<typeof loadPikafish>> | undefined

// AI 相关状态
const gameMode = ref<'pvp' | 'pve'>(props.againstComputer ? 'pve' : 'pvp')
const difficulty = ref<keyof typeof levels>(props.master ? 'master' : 'medium')
const aiThinking = ref(false)
let worker: Worker | undefined

const server = createServer()
const context = shallowRef<GameContext | null>(null)
const manual = computed(() => context.value?.manual.slice() ?? [])
const turn = computed(() => context.value?.status === GameStatus.Playing ? context.value.currentCamp : null)
provide('manual', manual)
const gameInterface = shallowRef<ReturnType<typeof createGameInterface> | null>(null)

const user1 = { id: '1', nickname: '用户A', firstCamp: Camp.RED, isReady: false }
const user2 = { id: '2', nickname: '用户B', firstCamp: Camp.BLACK, isReady: false }

server.join(user1)
server.join(user2)

const nextMode = ref(gameMode.value)
const nextLevel = ref(difficulty.value)
const settingsChanged = computed(() => nextMode.value !== gameMode.value || nextLevel.value !== difficulty.value)

function openSettings () {
  nextMode.value = gameMode.value
  nextLevel.value = difficulty.value
  settingsOpen.value = true
}

async function applySettings () {
  if (settingsChanged.value && nextMode.value === 'pve' && nextLevel.value === 'master' && !window.crossOriginIsolated) {
    preparing.value = true
    try {
      await navigator.serviceWorker.register(import.meta.env.BASE_URL + 'coi-serviceworker.js')
      await navigator.serviceWorker.ready
      if (!settingsOpen.value || nextMode.value !== 'pve' || nextLevel.value !== 'master') return
      const url = new URL(location.href)
      url.searchParams.set('pikafish', '1')
      location.replace(url)
    } catch {
      message.error('浏览器无法启用大师模式，请选择其他难度')
      nextLevel.value = 'hard'
    } finally {
      preparing.value = false
    }
    return
  }
  settingsOpen.value = false
  if (settingsChanged.value) {
    gameMode.value = nextMode.value
    difficulty.value = nextLevel.value
    handleRestart()
  }
}

onBeforeUnmount(() => {
  settingsOpen.value = false
  stopAI()
})

onMounted(() => {
  if (offlineMainRef.value) {
    server.readyOrCancelReady(user1, true)
    server.readyOrCancelReady(user2, true)

    gameInterface.value = createGameInterface(resources.value)

    gameInterface.value.mount(offlineMainRef.value as any)

    gameInterface.value.mainCanvas.addEventListener('click', (e) => {
      // 如果是 AI 回合或 AI 正在思考，不允许点击
      if (gameMode.value === 'pve' && (server.context.currentCamp === Camp.BLACK || aiThinking.value)) {
        return
      }
      server.moveOrSelect(server.context.players![server.context.currentCamp]!, gameInterface.value!.getPointer(e))
    })

    gameInterface.value.on('animation:finished', type => {
      if (type !== 'win') {
        gameInterface.value?.animations.clear()
      }

      if (context.value!.message.length > 0) {
        const msg = context.value!.message.shift()
        if (msg.type === 'animation') {
          runAnimation(msg.content)
        } else if (msg.type === 'tips') {
          runTips(msg.content)
        }
      }
    })

    server.on('game:start', context => { handleContextChange(context) })
    server.on('game:restart', () => { handleContextChange(server.context) })

    server.on('context:change', ({ context }) => { handleContextChange(context) })

    server.on('piece:move', () => {
      if (gameMode.value === 'pve' && difficulty.value === 'master') {
        const [from, to] = server.context.movePath
        moves.push(encodeMove(from, to))
      }
    })

    server.on('piece:select', ({ context }) => { handleContextChange(context) })

    server.on('piece:select:cancel', ({ context }) => { handleContextChange(context) })
    server.on('game:over', context => { handleContextChange(context) })

    server.start()
  }
})

useBoardSize(offlineMainRef, gameInterface, board => {
  board.setResource(resources.value)
  drawPosition(server.context)
})

watch(resources, value => {
  const board = gameInterface.value!
  board.setResource(value)
  board.clearMain()
  board.drawChessPieces(server.context.chessPieces)
})

function drawPosition (value: GameContext) {
  if (gameInterface.value) {
    gameInterface.value.clearAll()
    gameInterface.value.drawChessPieces(value.chessPieces)

    if (value.activePiece) {
      gameInterface.value.activePieceAnimation.stop()
      gameInterface.value.activePieceAnimation.run(value.activePiece)
    } else {
      gameInterface.value.activePieceAnimation.stop()
    }

    if (value.allowPoints) {
      gameInterface.value.drawAllowPoints(value.allowPoints)
    }

    if (value.movePath.length > 0) {
      gameInterface.value.drawCurrentStop(value.movePath.at(-1)!, switchCamp(value.currentCamp))
      gameInterface.value.drawLastStop(value.movePath[0], switchCamp(value.currentCamp))
    }
  }
}

const handleContextChange = (value: GameContext) => {
  context.value = value
  triggerRef(context)
  drawPosition(value)
  if (gameInterface.value) {
    if (context.value.message.length > 0) {
      const msg = context.value.message.shift()
      if (msg.type === 'animation') {
        runAnimation(msg.content)
      } else if (msg.type === 'tips') {
        runTips(msg.content)
      }
    }

    if (context.value.status === GameStatus.Finished) {
      message.info('游戏结束')
    }

    // AI 走棋逻辑
    if (gameMode.value === 'pve' && context.value.currentCamp === Camp.BLACK && context.value.status === GameStatus.Playing) {
      triggerAIMove()
    }
  }
}

function stopAI () {
  session?.abort()
  session = undefined
  engine?.dispose()
  engine = undefined
  worker?.terminate()
  worker = undefined
  aiThinking.value = false
}

function applyMove ({ from, to }: Pick<Move, 'from' | 'to'>) {
  server.moveOrSelect(user2, from)
  server.moveOrSelect(user2, to)
}

async function playMaster (signal: AbortSignal) {
  let move
  try {
    if (!engine) {
      thinkingStatus.value = '加载引擎…'
      const { loadPikafish } = await import('@/libs/PikafishEngine.js')
      if (signal.aborted) return
      const loaded = await loadPikafish(status => { thinkingStatus.value = status }, signal)
      if (signal.aborted) {
        loaded.dispose()
        return
      }
      engine = loaded
    }
    thinkingStatus.value = '思考中…'
    const best = await engine.play(moves)
    if (signal.aborted) return
    move = decodeMove(best, server.context)
  } catch (error) {
    if (signal.aborted) return
    // eslint-disable-next-line no-console
    console.error(error)
    stopAI()
    engineFailed.value = true
    message.error('皮卡鱼不可用，可用困难难度继续本局')
    return
  }
  applyMove(move)
  aiThinking.value = false
}

function continueHard () {
  engineFailed.value = false
  difficulty.value = 'hard'
  triggerAIMove()
}

function triggerAIMove () {
  if (aiThinking.value) return

  aiThinking.value = true
  if (difficulty.value === 'master') {
    session ??= new AbortController()
    void playMaster(session.signal)
    return
  }
  thinkingStatus.value = '思考中…'
  const current = new ChessWorker()
  worker = current
  current.onmessage = ({ data: move }: MessageEvent<Move | null>) => {
    if (worker !== current) return
    // 选中棋子也会触发局面更新，落子完成前保持思考状态。
    if (move) applyMove(move)
    stopAI()
  }
  current.onerror = () => {
    if (worker !== current) return
    stopAI()
    message.error('电脑走棋失败，请重新开始')
  }
  const request: SearchRequest = {
    chessPieces: server.context.chessPieces,
    currentCamp: server.context.currentCamp,
    difficulty: difficulty.value
  }
  current.postMessage(request)
}

const runAnimation = (name: string) => {
  if (!gameInterface.value) {
    return
  }

  switch (name) {
    case 'check':
      gameInterface.value.animations.check.run()
      break
    case 'checkMate':
      gameInterface.value.animations.checkMate.run()
      break
    case 'blackWin':
      gameInterface.value.animations.blackWin.run()
      break
    case 'redWin':
      gameInterface.value.animations.redWin.run()
      break
  }
}

const runTips = (content: string) => {
  message.destroy()
  message.info(content)
}

const handleRestart = () => {
  stopAI()
  moves.length = 0
  engineFailed.value = false
  // 对局中双方已准备。重复准备会发出旧局的 context:change，再次触发黑方搜索。
  if (server.context.status === GameStatus.Finished) {
    server.readyOrCancelReady(user1, true)
    server.readyOrCancelReady(user2, true)
  }
  server.restart()
}

const handleBack = (): void => {
  emits('update:mode', null)
}
</script>
<style scoped lang="scss">
.options {
  display: flex;
  gap: 6px;
  margin-bottom: 20px;
  button {
    flex: 1;
    border: 1px solid var(--line);
    border-radius: 8px;
    &[aria-pressed=true] {
      border-color: var(--red);
      background: #a7342110;
      color: var(--red);
    }
  }
}
h3 { font-size: 15px; margin-bottom: 8px; }
</style>
