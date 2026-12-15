<template>
  <div class="modes">
    <button class="ink-button" @click="emit('update:mode', GameMode.COMPUTER)">人机对战</button>
    <button class="secondary" @click="emit('update:mode', GameMode.OFFLINE)">同屏双人</button>
    <button class="secondary" @click="emit('update:mode', GameMode.ONLINE)">在线对战</button>
  </div>
</template>

<script setup lang="ts">
import { GameMode } from '@/definitions/index.js'
const emit = defineEmits<(e: 'update:mode', value: GameMode) => void>()
</script>

<style lang="scss" scoped>
.modes {
  display: grid;
  gap: 16px;
  width: 78%;
  margin: auto;
  button:not(.ant-btn) {
    min-height: 58px;
    font: 25px var(--brush);
    letter-spacing: .14em;
    border-radius: 6px;
    box-shadow: 0 4px 15px #392e1f16, inset 0 0 0 3px #ffffff26;
  }
  .secondary {
    background: #fffcf3ec;
    border: 1px solid #635d50;
    &:hover { color: var(--red); border-color: var(--red); }
  }
}
</style>
