<template>
  <a-config-provider
    :theme="{ token: { colorPrimary: '#a23527', colorText: '#243132', colorTextPlaceholder: '#68675f', colorBgContainer: '#fffcf5', controlHeight: 44, fontSize: 16 } }"
  >
    <main v-if="currentMode === null" class="home">
      <section class="welcome">
        <h1>中国象棋</h1>
        <form v-if="!nickname" @submit.prevent="saveNickname">
          <a-input v-model:value="draft" aria-label="昵称" placeholder="输入昵称" enterkeyhint="done" />
          <button class="ink-button" :disabled="!draft.trim()">进入棋局</button>
        </form>
        <mode-selector v-else v-model:mode="currentMode" />
      </section>
    </main>
    <online-game v-else-if="currentMode === GameMode.ONLINE" v-model:mode="currentMode" />
    <offline-game v-else :master="master" v-model:mode="currentMode" :against-computer="currentMode === GameMode.COMPUTER" />
    <div v-if="loading" class="loading">
      <a-spin size="small" /> 正在加载棋盘
      <button @click="loading = false">跳过</button>
    </div>
  </a-config-provider>
</template>

<script setup lang="ts">
import { GameMode, NICKNAME_KEY } from './definitions/index.js'
import OnlineGame from './pages/OnlineGame/index.vue'
import { loadResources } from '@/libs/Resource.js'

const OfflineGame = defineAsyncComponent(() => import('./pages/OfflineGame.vue'))
// GitHub Pages 首次启用大师需要一次导航才能取得跨源隔离响应头。
const entry = new URL(location.href)
const master = ref(entry.searchParams.has('pikafish'))
if (master.value) {
  entry.searchParams.delete('pikafish')
  history.replaceState(history.state, '', entry)
}
const currentMode = ref<GameMode | null>(master.value ? GameMode.COMPUTER : null)
watch(currentMode, () => { master.value = false })
const nickname = ref(localStorage.getItem(NICKNAME_KEY) ?? '')
const draft = ref('')
const resources = ref<any>({})
const loading = ref(true)

onMounted(async () => {
  try {
    resources.value = await loadResources()
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(err)
  } finally {
    loading.value = false
  }
})

function saveNickname () {
  nickname.value = draft.value.trim()
  localStorage.setItem(NICKNAME_KEY, nickname.value)
}

provide('resources', resources)
provide('nickname', nickname)
</script>

<style scoped lang="scss">
.home, .loading {
  display: grid;
  place-items: center;
  min-height: 100dvh;
}
.home { padding: 32px 16px 10dvh; }
.welcome {
  width: min(100%, 350px);
  text-align: center;
  h1 {
    font: clamp(54px, 15vw, 84px)/1.2 var(--brush);
    color: var(--ink);
    margin: 0 0 clamp(28px, 6dvh, 60px);
    text-shadow: 0 2px 12px var(--paper);
  }
  h1::after {
    content: '';
    display: block;
    margin: 12px auto 0;
    height: 3px;
    width: 100px;
    background: var(--red);
    clip-path: polygon(0 60%, 40% 0, 100% 25%, 60% 100%);
  }
  form { display: grid; gap: 14px; width: 85%; margin: auto; }
  input { height: 50px; text-align: center; background: #fffdf5ee; }
}
@media (max-height: 480px) and (orientation: landscape) {
  .home { padding: 16px; }
  .welcome {
    display: flex;
    width: min(88%, 700px);
    align-items: center;
    gap: 32px;
    h1 { font-size: clamp(40px, 8vw, 66px); margin: 0; white-space: nowrap; }
  }
}
.loading {
  position: fixed;
  inset: 0;
  background: #fffcf2ee;
  z-index: 1000;
  grid-auto-flow: column;
  justify-content: center;
  gap: 12px;
  button { color: var(--red); }
}
</style>
