<template>
  <div class="main-container">
    <header class="header">
      <a-button
        class="btn-back"
        size="small"
        @click="emit('leave')"
      >
        <LeftOutlined />
        退出
      </a-button>
      <h1 class="title">
        {{ waiting ? '等待答复' : '好友对战' }}
      </h1>

      <div class="mini-operations">
        <a-button
          @click="chatDrawerVisible = !chatDrawerVisible"
        >
          <message-outlined />
        </a-button>

        <a-button
          @click="manualDrawerVisible = !manualDrawerVisible"
        >
          <profile-outlined />
        </a-button>

        <drawer
          v-model:open="chatDrawerVisible"
          title="对话"
          width="90%"
        >
          <game-aside-chat @chat="handleChat" />
        </drawer>

        <drawer
          v-model:open="manualDrawerVisible"
          title="棋谱"
          width="90%"
        >
          <game-aside-manual />
        </drawer>
      </div>
    </header>

    <div class="container">
      <main class="main">
        <camp-seat
          :isSpectator="!isPlayer"
          :user="enemyPlayer"
        />
        <div ref="gameMainRef" class="game-main"></div>
        <camp-seat
          :isSpectator="!isPlayer"
          :user="selfPlayer"
        />
      </main>

      <footer v-if="isPlayer && !waiting" class="footer">
        <template v-if="[GameStatus.Init, GameStatus.Finished].includes(gameStatus)">
          <a-button
            :type="selfPlayer?.isReady ? 'primary' : 'default'"
            class="btn"
            @click="handleReadyBtnClick"
          >
            {{ selfPlayer?.isReady ? '取消准备' : '准备' }}
          </a-button>

          <a-radio-group
            v-model:value="firstCamp"
            name="firstCamp"
            :options="[
              { label: '红先', value: Camp.RED },
              { label: '黑先', value: Camp.BLACK }
            ]"
          />

          <a-button
            class="btn"
            @click="handleSwitchCamp"
          >
            交换阵营
          </a-button>
        </template>

        <template v-else>
          <a-button
            class="btn"
            type="dashed"
            :disabled="!manual.length || context?.currentCamp === currentUserCamp"
            @click="handleRequestUndo"
          >
            悔棋
          </a-button>

          <a-button
            class="btn"
            type="dashed"
            danger
            @click="handleGiveUp"
          >
            投降
          </a-button>
        </template>
      </footer>
    </div>

    <aside class="aside">
      <game-aside
        @chat="handleChat"
      />
    </aside>
  </div>
</template>

<script setup lang="ts">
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

const chatDrawerVisible = ref(false)
const manualDrawerVisible = ref(false)

const context = inject('context', ref<GameContext | null>(null))
const currentUser = inject('currentUser', ref<UserLike | null>())
const resources = inject('resources', ref<any>({}))

const firstCamp = ref(Camp.RED) // 玩家推荐先手

const gameMainRef = ref<HTMLElement | null>(null)

const gameInterface = ref<ReturnType<typeof createGameInterface> | null>(null)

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

onBeforeUnmount(() => {
  gameInterface.value!.clearAll()
  gameInterface.value!.destroy(gameMainRef.value!)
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

  if (context.message.length > 0) {
    const msg = context.message.shift()
    if (msg.type === 'animation') {
      runAnimation(msg.content)
    } else if (msg.type === 'tips') {
      runTips(msg.content)
    }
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
  emit('action', { type: 'request', kind: 'swap' })
}

const handleRequestUndo = () => {
  Modal.confirm({
    title: '向对方申请悔棋吗？',
    onOk: () => emit('action', { type: 'request', kind: 'undo' })
  })
}

const handleGiveUp = () => {
  Modal.confirm({
    title: '确定投降吗？',
    onOk: () => emit('action', { type: 'resign' })
  })
}

const handleChat = (content: string) => emit('chat', content)

provide('context', context)
provide('manual', manual)
</script>

<style lang="scss" scoped>
.main-container {
  display: flex;
  flex-direction: column;
  gap: 16px;
  position: fixed;
  left: 0;
  top: 0;
  width: 100vw;
  height: 100vh;

  @media screen and (max-width: 640px) {
    height: calc(100vh - 98px); // 预留点空间，底部看不到啊兄弟
  }

  .header {
    padding: 8px;

    .btn-back {
      position: absolute;
      left: 8px;
      top: 8px;
    }

    .title {
      margin: 0;
      text-align: center;
      line-height: 24px;
    }

    .mini-operations {
      display: none;

      @media screen and (max-width: 640px) {
        position: absolute;
        right: 8px;
        top: 8px;
        display: flex;
        gap: 8px;
      }
    }
  }

  .container {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 16px;
    width: calc(100% - 320px);

    @media screen and (max-width: 640px) {
      width: 100%;
    }

    .main {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 16px;
      position: relative;

      .game-main {
        flex: 1;
      }
    }

    .footer {
      display: flex;
      justify-content: space-between;
      padding: 8px 16px;

      .btn {
        width: 120px;
        height: 32px;
        padding-left: 0;
        border: 0;
        color: #fff;
        font-size: 20px;
        box-shadow: unset;
        background: url(@/assets/imgs/btn1.png) no-repeat center center / 120px 32px;

        &:hover {
          color: var(--red);
        }
      }

      :deep(.ant-radio-group) {
        .ant-radio-wrapper {
          position: relative;
          width: 32px;
          height: 32px;
          background: url(@/assets/imgs/btn2.png) no-repeat center center / 100% 100%;

          .ant-radio {
            opacity: 0;
          }

          > span:last-of-type {
            display: block;
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            height: 100%;
            text-align: center;
            line-height: 32px;
            padding: 0;
            font-size: 12px;
            color: #fff;
          }

          &.ant-radio-wrapper-checked {
            > span:last-of-type {
              color: var(--red);
            }
          }
        }
      }
    }
  }

  .aside {
    position: absolute;
    right: 0;
    top: 40px;
    width: 320px;
    height: calc(100% - 40px);

    @media screen and (max-width: 640px) {
      display: none;
    }
  }
}
</style>
