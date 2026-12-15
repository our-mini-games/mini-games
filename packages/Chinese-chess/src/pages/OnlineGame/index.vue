<template>
  <game-lobby
    v-if="!context"
    :key="stage === 'idle' ? 'start' : 'session'"
    :stage="stage"
    :code="code"
    @back="stage === 'idle' ? emit('update:mode', null) : close()"
    @begin="begin"
    @connect="connect"
  />
  <game-main
    v-else
    :waiting="waiting"
    @leave="close()"
    @action="dispatch"
    @chat="chat"
  />
</template>

<script setup lang="ts">
import { Modal } from 'ant-design-vue'
import { Camp, type GameContext } from 'chinese-chess-service'
import useWebRTC from '@/composables/useWebRTC.js'
import { createMatch, type Action, type Role, type Snapshot } from '@/libs/OnlineMatch.js'
import type { ChatInfo } from '@/types/index.js'
import GameLobby from './GameLobby.vue'
import GameMain from './GameMain.vue'

const emit = defineEmits<(e: 'update:mode', value: null) => void>()
const nickname = inject<Ref<string>>('nickname')!.value
const currentUser = ref({ id: 'host' as Role, nickname })
const context = ref<GameContext | null>(null)
const chatList = ref<ChatInfo[]>([])
const waiting = ref(false)
let match: ReturnType<typeof createMatch> | undefined
let opponent = ''

const { stage, code, begin, connect, close, send } = useWebRTC(nickname, (role, name) => {
  currentUser.value.id = role
  opponent = name
  if (role === 'host') {
    match = createMatch(nickname, name)
    publish(match.snapshot())
  }
}, receive, () => {
  Modal.destroyAll()
  match = undefined
  context.value = null
  waiting.value = false
  chatList.value = []
})

function render (state: Snapshot) {
  context.value = state.context
  waiting.value = !!state.pending
  if (state.pending && state.pending.from !== currentUser.value.id) {
    Modal.confirm({
      title: state.pending.kind === 'swap' ? '同意交换阵营吗？' : '同意对方悔棋吗？',
      okText: '同意',
      cancelText: '拒绝',
      onOk: () => dispatch({ type: 'reply', agree: true }),
      onCancel: () => dispatch({ type: 'reply', agree: false })
    })
  }
}

function publish (state?: Snapshot) {
  if (!state) return
  if (send({ type: 'state', state })) render(state)
}

function dispatch (action: Action) {
  if (match) publish(match.apply('host', action))
  else send(action)
}

function chat (content: string, local = true) {
  const role = currentUser.value.id
  chatList.value.push({
    content,
    userId: local ? role : role === 'host' ? 'guest' : 'host',
    nickname: local ? nickname : opponent,
    roomId: 'direct',
    createdTime: Date.now()
  })
  if (local) send({ type: 'chat', content })
}

function receive (raw: string) {
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    close('收到无效的对局信息')
    return
  }
  if (data?.type === 'chat' && typeof data.content === 'string') {
    chat(data.content, false)
  } else if (match) {
    switch (data?.type) {
      case 'move':
        if (!Number.isInteger(data.point?.x) || !Number.isInteger(data.point?.y)) return
        break
      case 'ready':
        if (![Camp.RED, Camp.BLACK].includes(data.firstCamp)) return
        break
      case 'request':
        if (!['swap', 'undo'].includes(data.kind)) return
        break
      case 'reply':
        if (typeof data.agree !== 'boolean') return
        break
      case 'resign':
        break
      default:
        return
    }
    publish(match.apply('guest', data))
  } else if (data?.type === 'state' && data.state?.context?.players?.red && data.state.context.players.black) {
    render(data.state)
  }
}

provide('currentUser', currentUser)
provide('context', context)
provide('chatList', chatList)
</script>
