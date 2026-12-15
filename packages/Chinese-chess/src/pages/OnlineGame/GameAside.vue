<template>
  <div class="game-aside">
    <h2>棋谱</h2>
    <game-aside-manual />
    <h2>聊天</h2>
    <game-aside-chat
      @chat="emits('chat', $event)"
    />
  </div>
</template>

<script setup lang="ts">
import GameAsideManual from './GameAsideManual.vue'
import GameAsideChat from './GameAsideChat.vue'

const emits = defineEmits<(e: 'chat', content: string) => void>()
</script>

<style scoped lang="scss">
.game-aside {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto minmax(0, 1.2fr);
  height: 100%;
  min-height: 0;
  h2 { margin-bottom: 4px; }
}
</style>
