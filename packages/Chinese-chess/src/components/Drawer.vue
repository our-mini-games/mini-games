<template>
  <Teleport to="body">
    <Transition name="sheet">
      <div v-if="open" class="drawer" @keydown.esc="close">
        <div class="drawer-mask" @click="close"></div>
        <section class="drawer-container" role="dialog" aria-modal="true" :aria-label="title">
          <header>
            <h2>{{ title }}</h2>
            <button aria-label="关闭" @click="close"><CloseOutlined /></button>
          </header>
          <div class="drawer-body"><slot /></div>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
defineProps<{ open: boolean, title: string }>()
const emit = defineEmits<(e: 'update:open', value: boolean) => void>()
const close = () => emit('update:open', false)
</script>

<style lang="scss" scoped>
.drawer, .drawer-mask { position: fixed; inset: 0; }
.drawer {
  z-index: 950;
  display: grid;
  place-items: center;
}
.drawer-mask { background: rgba(26, 35, 35, .42); }
.drawer-container {
  position: relative;
  display: flex;
  flex-direction: column;
  background: var(--paper);
  width: min(420px, 100%);
  max-height: 94dvh;
  border-radius: 15px;
  padding: 8px 20px max(20px, env(safe-area-inset-bottom));
  box-shadow: 0 16px 60px #24262233;
  @media (max-width: 600px) {
    align-self: end;
    border-radius: 18px 18px 0 0;
  }
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid var(--line);
  margin-bottom: 14px;
  h2 { font: 24px var(--brush); margin: 0; }
  button { margin-right: -12px; }
}
.drawer-body {
  overflow: auto;
  min-height: 0;
  :deep(.section) { height: min(55dvh, 440px); }
}
.sheet-enter-active, .sheet-leave-active {
  transition: opacity .18s;
  .drawer-container { transition: transform .18s; }
}
.sheet-enter-from, .sheet-leave-to {
  opacity: 0;
  .drawer-container { transform: translateY(32px); }
}
</style>
