<template>
  <section class="section manual-wrapper">
    <p v-if="!manual.length" class="empty">暂无着法</p>
    <ol v-else ref="manualListRef" class="manual-list">
      <li v-for="(item, index) of manual" :key="index" class="manual-item" :class="item.camp">
        <small>{{ index + 1 }}</small>{{ item.value }}
      </li>
    </ol>
  </section>
</template>

<script setup lang="ts">
import type { ComputedRef } from 'vue'
import type { GameContext } from 'chinese-chess-service'

const manualListRef = ref<HTMLElement | null>(null)
const manual = inject<ComputedRef<GameContext['manual']>>('manual')!
watch(() => manual.value.length, async () => {
  await nextTick()
  const list = manualListRef.value
  if (list) list.scrollTop = list.scrollHeight
}, { immediate: true })
</script>

<style scoped lang="scss">
.manual-wrapper { height: 100%; min-height: 0; }
.empty {
  margin: 0;
  height: 100%;
  display: grid;
  place-items: center;
  color: var(--muted);
}
.manual-list {
  height: 100%;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  list-style: none;
  align-content: start;
  overflow: auto;
  margin: 0;
  padding: 0;
}
.manual-item {
  padding: 9px 0;
  border-bottom: 1px solid var(--line);
  font: 16px var(--serif);
  &.red { color: var(--red); }
  small {
    display: inline-block;
    color: var(--muted);
    width: 30px;
    font: 12px system-ui;
  }
}
</style>
