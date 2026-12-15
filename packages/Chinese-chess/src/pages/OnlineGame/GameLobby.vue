<template>
  <main class="lobby">
    <section>
      <a-button type="link" @click="emit('back')">
        <LeftOutlined />{{ stage === 'idle' ? '首页' : '取消连接' }}
      </a-button>
      <h1>好友对战</h1>
      <template v-if="stage === 'idle'">
        <a-button type="primary" size="large" block @click="emit('begin')">创建对局</a-button>
        <a-divider>收到好友邀请？</a-divider>
        <a-textarea v-model:value="input" :rows="4" placeholder="粘贴邀请信息" />
        <a-button block :disabled="!input.trim()" @click="emit('begin', input)">生成回复</a-button>
      </template>
      <a-spin v-else-if="stage === 'gathering' || stage === 'connecting'">
        <p>{{ stage === 'gathering' ? '正在生成连接信息…' : '正在连接好友…' }}</p>
      </a-spin>
      <template v-else>
        <p>{{ stage === 'invite' ? '把邀请发给好友，等对方生成回复。' : '把回复发回房主，保持页面打开，等待连接。' }}</p>
        <textarea ref="output" :value="code" readonly rows="3" @click="output?.select()"></textarea>
        <a-button type="primary" block @click="copy">
          {{ stage === 'invite' ? '复制邀请' : '复制回复' }}
        </a-button>
        <template v-if="stage === 'invite'">
          <a-textarea v-model:value="input" :rows="3" placeholder="粘贴好友的回复" />
          <a-button block :disabled="!input.trim()" @click="emit('connect', input)">连接好友</a-button>
        </template>
      </template>
    </section>
  </main>
</template>

<script setup lang="ts">
import { message } from 'ant-design-vue'

const props = defineProps<{ stage: string, code: string }>()
const emit = defineEmits<{
  (e: 'back'): void
  (e: 'begin', invite?: string): void
  (e: 'connect', answer: string): void
}>()
const input = ref('')
const output = ref<HTMLTextAreaElement>()

async function copy () {
  try {
    await navigator.clipboard.writeText(props.code)
    message.success('已复制')
  } catch {
    output.value!.select()
    message.info('已选中，请手动复制')
  }
}
</script>

<style scoped lang="scss">
.lobby {
  min-height: 100dvh;
  display: grid;
  place-items: center;
  padding: max(16px, env(safe-area-inset-top)) 12px max(16px, env(safe-area-inset-bottom));
  box-sizing: border-box;

  section {
    display: grid;
    width: min(440px, calc(100vw - 24px));
    gap: 16px;
    justify-items: start;
    padding: clamp(14px, 5vw, 30px);
    background: #fdfaf2f2;
    border: 1px solid var(--line);
    border-radius: 16px;
    box-shadow: 0 12px 36px #26313316;
    grid-template-columns: minmax(0, 1fr);
    h1 { font: 32px var(--brush); }
    :deep(.ant-btn-link) { color: var(--ink); padding: 0; }
  }

  h1, p, :deep(.ant-divider) {
    margin: 0;
  }

  textarea[readonly] {
    width: 100%;
    box-sizing: border-box;
    border: 1px solid #d9d9d9;
    background: #fafafa;
    padding: 8px;
    border-radius: 6px;
    overflow-wrap: anywhere;
  }
}
</style>
