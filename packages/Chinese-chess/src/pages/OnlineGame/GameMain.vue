<template>
  <div class="match online-game">
    <header class="match-header">
      <button @click="emit('leave')"><LeftOutlined /> 退出</button>
      <h1>{{ waiting ? '等待答复' : '好友对战' }}</h1>
      <span>{{ manual.length }} 手</span>
    </header>

    <div class="table">
      <camp-seat
        class="opponent"
        :camp="enemyPlayer.camp"
        :name="enemyPlayer.nickname"
        :active="turn === enemyPlayer.camp"
        :status="turn === enemyPlayer.camp ? '对方走棋' : !turn && enemyPlayer.isReady ? '已准备' : ''"
      />
      <div class="board-space"><div ref="gameMainRef" class="board game-main"></div></div>
      <camp-seat
        class="self"
        :camp="selfPlayer.camp"
        :name="selfPlayer.nickname"
        detail="我"
        :active="turn === selfPlayer.camp"
        :status="turn === selfPlayer.camp ? '轮到你了' : !turn && selfPlayer.isReady ? '已准备' : ''"
      />
    </div>

    <aside class="match-side aside"><game-aside @chat="handleChat" /></aside>
    <footer class="actions" v-if="isPlayer">
      <button class="compact-only" @click="manualDrawerVisible = true"><ProfileOutlined />棋谱</button>
      <button class="compact-only" @click="chatDrawerVisible = true"><MessageOutlined />聊天</button>
      <template v-if="!turn">
        <button @click="optionsOpen = true" :disabled="waiting"><SettingOutlined />设置</button>
        <button class="ink-button" @click="handleReadyBtnClick" :disabled="waiting">
          {{ selfPlayer.isReady ? '取消准备' : '准备' }}
        </button>
      </template>
      <template v-else>
        <button :disabled="waiting || !manual.length || turn === currentUserCamp" @click="handleRequestUndo">
          <RollbackOutlined />悔棋
        </button>
        <button :disabled="waiting" @click="handleGiveUp"><FlagOutlined />投降</button>
      </template>
    </footer>

    <drawer v-model:open="optionsOpen" title="对局设置">
      <div class="preference">
        <strong>先手偏好</strong>
        <a-radio-group v-model:value="firstCamp" :disabled="selfPlayer.isReady">
          <a-radio-button :value="Camp.RED">红先</a-radio-button>
          <a-radio-button :value="Camp.BLACK">黑先</a-radio-button>
        </a-radio-group>
      </div>
      <button class="ink-button" @click="handleSwitchCamp">交换阵营</button>
    </drawer>
    <drawer v-model:open="chatDrawerVisible" title="聊天"><game-aside-chat @chat="handleChat" /></drawer>
    <drawer v-model:open="manualDrawerVisible" title="棋谱"><game-aside-manual /></drawer>
  </div>
</template>

<script setup lang="ts">
import useBoardSize from '@/composables/useBoardSize.js'
import type { Action } from '@/libs/OnlineMatch.js'
import { createGameInterface, GameStatus, Camp, switchCamp, type GameContext, type UserLike } from 'chinese-chess-service/client'
import { Modal, message } from 'ant-design-vue'
import GameAside from './GameAside.vue'
import Drawer from '@/components/Drawer.vue'

const props = defineProps<{ waiting: boolean }>()
const emit = defineEmits<{
  (e: 'action', value: Action): void
  (e: 'chat', content: string): void
  (e: 'leave'): void
}>()

const GameAsideChat = defineAsyncComponent(() => import('./GameAsideChat.vue'))
const GameAsideManual = defineAsyncComponent(() => import('./GameAsideManual.vue'))

const optionsOpen = ref(false)
const chatDrawerVisible = ref(false)
const manualDrawerVisible = ref(false)

const context = inject('context', ref<GameContext | null>(null))
const currentUser = inject('currentUser', ref<UserLike | null>())
const resources = inject('resources', ref<any>({}))

const firstCamp = ref(Camp.RED) // 玩家推荐先手

const gameMainRef = ref<HTMLElement | null>(null)

const gameInterface = shallowRef<ReturnType<typeof createGameInterface> | null>(null)

const manual = computed(() => context.value?.manual ?? [])

onMounted(() => {
  if (gameMainRef.value) {
    gameInterface.value = createGameInterface(resources.value)
    gameInterface.value.mount(gameMainRef.value as Element)

    gameInterface.value.setRotate(currentUserCamp.value === Camp.BLACK ? Math.PI : 0)
    handleContextChange(context.value!, gameInterface.value)

    gameInterface.value.mainCanvas.addEventListener('click', (e) => {
      if (props.waiting || gameStatus.value !== GameStatus.Playing || context.value?.currentCamp !== currentUserCamp.value) return
      emit('action', { type: 'move', point: gameInterface.value!.getPointer(e) })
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
  }
})

useBoardSize(gameMainRef, gameInterface, board => {
  board.setResource(resources.value)
  drawPosition(context.value!, board)
})

const currentUserCamp = computed(() => {
  if (!context.value || !currentUser.value) {
    return null
  }
  return context.value.players?.[Camp.RED]?.id === currentUser.value.id
    ? Camp.RED
    : context.value.players?.[Camp.BLACK]?.id === currentUser.value.id
      ? Camp.BLACK
      : null
})

const isPlayer = computed(() => {
  return currentUserCamp.value !== null
})

const players = computed(() => context.value?.players)

const selfPlayer = computed<any>(() => {
  if (!players.value || !currentUser.value) {
    return null
  }

  if (!currentUserCamp.value) {
    return { ...players.value?.[Camp.RED], camp: Camp.RED }
  }
  return { ...players.value[currentUserCamp.value], camp: currentUserCamp.value }
})

const enemyPlayer = computed<any>(() => {
  if (!players.value || !currentUser.value) {
    return null
  }
  if (!currentUserCamp.value) {
    return { ...players.value?.[Camp.BLACK], camp: Camp.BLACK }
  }
  return {
    ...players.value[currentUserCamp.value === Camp.RED ? Camp.BLACK : Camp.RED],
    camp: currentUserCamp.value === Camp.RED ? Camp.BLACK : Camp.RED
  }
})

const gameStatus = computed(() => context.value?.status ?? GameStatus.Init)

const turn = computed(() => gameStatus.value === GameStatus.Playing ? context.value!.currentCamp : null)
watch([turn, () => props.waiting], () => { optionsOpen.value = false })

const handleReadyBtnClick = () => {
  emit('action', { type: 'ready', firstCamp: firstCamp.value })
}

watch(context, value => {
  if (value) handleContextChange(value, gameInterface.value!)
})

watch(currentUserCamp, camp => {
  const board = gameInterface.value!
  board.setRotate(camp === Camp.BLACK ? Math.PI : 0)
  // setRotate redraws the board with the resources captured at creation.
  board.setResource(resources.value)
})

watch(resources, value => {
  const board = gameInterface.value!
  board.setResource(value)
  board.clearMain()
  board.drawChessPieces(context.value!.chessPieces)
})

const handleContextChange = (context: GameContext, gameInterface: ReturnType<typeof createGameInterface>) => {
  drawPosition(context, gameInterface)
  if (context.message.length > 0) {
    const msg = context.message.shift()
    if (msg.type === 'animation') {
      runAnimation(msg.content)
    } else if (msg.type === 'tips') {
      runTips(msg.content)
    }
  }
}

const drawPosition = (context: GameContext, gameInterface: ReturnType<typeof createGameInterface>) => {
  gameInterface.clearAll()
  gameInterface.drawChessPieces(context.chessPieces)

  if (context.activePiece) {
    if (context.players![context.currentCamp]!.id === currentUser.value!.id) {
      gameInterface.activePieceAnimation.stop()
      gameInterface.activePieceAnimation.run(context.activePiece, currentUserCamp.value === Camp.BLACK ? Math.PI : 0)
    }
  } else {
    gameInterface.activePieceAnimation.stop()
  }

  if (context.allowPoints) {
    gameInterface.drawAllowPoints(context.allowPoints)
  }

  if (context.movePath.length > 0) {
    gameInterface.drawCurrentStop(context.movePath.at(-1)!, switchCamp(context.currentCamp))
    gameInterface.drawLastStop(context.movePath[0], switchCamp(context.currentCamp))
  }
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
  if (context.value && currentUser.value && currentUserCamp.value) {
    if (context.value.players?.[currentUserCamp.value]?.id === currentUser.value.id) {
      message.destroy()
      message.info(content)
    }
  }
}

const handleSwitchCamp = () => {
  optionsOpen.value = false
  emit('action', { type: 'request', kind: 'swap' })
}

const handleRequestUndo = () => {
  Modal.confirm({
    title: '向对方申请悔棋吗？',
    okText: '申请',
    cancelText: '取消',
    onOk: () => emit('action', { type: 'request', kind: 'undo' })
  })
}

const handleGiveUp = () => {
  Modal.confirm({
    title: '确定投降吗？',
    okText: '投降',
    cancelText: '取消',
    onOk: () => emit('action', { type: 'resign' })
  })
}

const handleChat = (content: string) => emit('chat', content)

provide('context', context)
provide('manual', manual)
</script>
<style scoped lang="scss">
.preference {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}
.actions button:not(.ant-btn) {
  flex-direction: column;
  gap: 2px;
  font-size: 14px;
  &.ink-button { flex: 1.35; }
}
</style>
