<template>
  <div class="camp-seat" :class="[camp, { active }]">
    <span class="disc">{{ camp === Camp.RED ? '帅' : '将' }}</span>
    <strong>{{ name }}</strong>
    <span v-if="detail" class="detail">{{ detail }}</span>
    <span v-if="status" class="turn" aria-live="polite">{{ status }}</span>
  </div>
</template>

<script setup lang="ts">
import { Camp } from 'chinese-chess-service'
defineProps<{
  camp: Camp
  name: string
  detail?: string
  status?: string
  active: boolean
}>()
</script>

<style scoped lang="scss">
.camp-seat {
  --camp: var(--ink);
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 0 12px;
  min-width: 0;
  height: 46px;
  font-size: 15px;
  &.red { --camp: var(--red); }
  strong {
    text-overflow: ellipsis;
    white-space: nowrap;
    overflow: hidden;
  }
}
.disc {
  flex: none;
  display: grid;
  place-items: center;
  border: 1px solid;
  border-radius: 50%;
  width: 30px;
  height: 30px;
  font: 20px var(--brush);
  color: var(--camp);
  background: var(--paper);
  box-shadow: inset 0 0 0 2px var(--paper), inset 0 0 0 3px currentColor;
}
.detail { color: var(--muted); font-size: 13px; }
.turn {
  margin-left: auto;
  color: var(--camp);
  font-size: 14px;
  white-space: nowrap;
}
.active .turn::before {
  content: '';
  display: inline-block;
  margin: 0 7px 2px 0;
  background: currentColor;
  border-radius: 50%;
  width: 7px;
  height: 7px;
  animation: breathe 1.8s infinite alternate;
}
@keyframes breathe { to { opacity: .45; } }
</style>
