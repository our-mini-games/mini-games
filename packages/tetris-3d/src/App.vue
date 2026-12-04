<template>
  <main class="game-shell">
    <header class="game-header">
      <div class="heading">
        <a class="back-link" href="/mini-games/" aria-label="返回游戏合集">←</a>
        <h1>3D 俄罗斯方块</h1>
        <span class="board-size">6 × 6 × 20</span>
      </div>
      <button v-if="game.status === 'playing' || game.status === 'paused'" class="arcade-button pause-button" @click="togglePause">
        {{ game.status === 'paused' ? '继续' : '暂停' }} <kbd>P</kbd>
      </button>
    </header>

    <div class="game-layout">
      <section ref="playArea" class="play-area" tabindex="0" aria-label="三维俄罗斯方块游戏区">
        <div class="board-heading">
          <span class="playing-status"><i />{{ statusText }}</span>
          <span>填满一层，消除 36 格</span>
        </div>
        <div id="scene" ref="boardElement" role="img" :aria-label="boardDescription" />
        <div class="height-scale" aria-hidden="true"><span>20</span><span>15</span><span>10</span><span>5</span><span>0</span></div>
        <div class="piece-legend"><span><i class="solid-dot" />当前方块</span><span><i class="ghost-dot" />落点</span></div>
        <div class="view-control">
          <button class="icon-button" aria-label="向左切换视角" @click="turnView(-1)">↶ <kbd>A</kbd></button>
          <div class="view-pips" :aria-label="`当前为第 ${view + 1} 个视角`"><i v-for="n in 4" :key="n" :class="{ active: view === n - 1 }" /></div>
          <button class="icon-button" aria-label="向右切换视角" @click="turnView(1)"><kbd>D</kbd> ↷</button>
        </div>
        <div v-if="game.status !== 'playing' || renderError" class="state-cover">
          <div class="state-content">
            <h2>{{ renderError ? '无法显示三维棋盘' : statusText }}</h2>
            <p v-if="renderError" class="state-detail">{{ renderError }}</p>
            <p v-else-if="game.status === 'ready'" class="state-detail">旋转并堆叠方块，填满水平层。</p>
            <p v-else-if="game.status === 'finished'" class="state-detail">得分 {{ game.score.toLocaleString() }} · 已消除 {{ game.cleared }} 层</p>
            <template v-if="!renderError">
              <button v-if="game.status === 'paused'" class="arcade-button arcade-button--primary resume-button" @click="resume">继续游戏 <kbd>P</kbd></button>
              <button v-else class="arcade-button arcade-button--primary start-button" @click="startAndFocus">{{ game.status === 'ready' ? '开始游戏' : '再来一局' }}</button>
              <button v-if="game.status === 'paused'" class="arcade-button restart-button" @click="startAndFocus">重新开始</button>
            </template>
          </div>
        </div>
      </section>

      <aside class="game-aside" aria-label="游戏信息和单层俯视图">
        <section class="score-block">
          <h2>得分</h2><strong class="score" aria-live="polite">{{ game.score.toLocaleString() }}</strong>
          <div class="game-metrics"><span>等级 <b>{{ game.level }}</b></span><span>已消除 <b>{{ game.cleared }} 层</b></span></div>
        </section>
        <section class="next-block"><h2>下一块</h2><div id="next-scene" ref="nextElement" role="img" :aria-label="`下一块：${SHAPES[game.next].name}`" /></section>
        <section class="layer-block">
          <div class="layer-heading"><h2>单层俯视</h2><strong>第 {{ layer }} 层</strong></div>
          <div class="layer-grid" role="img" :aria-label="`第 ${layer} 层，已填 ${layerCount} 格，共 36 格`">
            <span v-for="(cell, i) in layerCells" :key="i" class="layer-cell" :class="cell ? 'filled' : 'hole'" />
          </div>
          <div class="layer-footer"><span>已填 {{ layerCount }} / 36</span><span><i />空位</span></div>
          <div class="layer-selector"><label for="layer-range">查看层高</label><input id="layer-range" v-model.number="layer" type="range" min="1" max="20"><output for="layer-range">{{ layer }}</output></div>
          <p class="layer-tip"><kbd>[</kbd><kbd>]</kbd> 切换层高</p>
        </section>
      </aside>
    </div>

    <footer class="keyboard-guide" aria-label="键盘操作">
      <span><kbd>↑ ↓ ← →</kbd> 移动</span><span><kbd>Q W E</kbd> 三轴旋转 <small>Shift 反向</small></span>
      <span><kbd>S</kbd> 加速</span><span><kbd>空格</kbd> 落底</span>
      <button class="help-button" @click="openHelp">操作说明 <span>?</span></button>
    </footer>
    <dialog ref="helpDialog" class="help-dialog" @close="helpOpen = false">
      <button class="close-help icon-button" aria-label="关闭操作说明" @click="helpOpen = false">×</button>
      <h2>键盘操作</h2>
      <dl>
        <dt>↑ ↓ ← →</dt><dd>沿当前视角的棋盘格移动</dd>
        <dt>Q / W / E</dt><dd>前后翻 / 左右翻 / 水平转</dd>
        <dt>Shift + Q / W / E</dt><dd>反方向旋转</dd>
        <dt>A / D</dt><dd>向左 / 向右切换视角</dd>
        <dt>S / 空格</dt><dd>按住加速 / 直接落底</dd>
        <dt>[ / ]</dt><dd>查看下层 / 上层</dd>
        <dt>P</dt><dd>暂停或继续</dd>
      </dl>
    </dialog>
  </main>
</template>

<script setup lang="ts">
import useGame from './composables/useGame.js'
import { index, SHAPES } from './lib/game.js'
import GameScene from './lib/Scene.js'

const { game, view, layer, helpOpen, start, togglePause, changeView, openHelp } = useGame()
const playArea = ref<HTMLElement>()
const boardElement = ref<HTMLElement>()
const nextElement = ref<HTMLElement>()
const helpDialog = ref<HTMLDialogElement>()
const renderError = ref('')
let scene: GameScene | undefined

const statusText = computed(() => ({ ready: '准备开始', playing: '游戏中', paused: '已暂停', finished: '本局结束' })[game.value.status])
const boardDescription = computed(() => {
  const active = game.value.active
  return active === null ? '本局结束，三维棋盘' : `三维棋盘，当前方块：${SHAPES[active.kind].name}，高度 ${active.position.y + 1}`
})
const layerCells = computed(() => {
  return Array.from({ length: 36 }, (_, i) => {
    let x = i % 6
    let z = Math.floor(i / 6)
    for (let turn = 0; turn < view.value; turn++) [x, z] = [z, 5 - x]
    return game.value.board[index(x, layer.value - 1, z)]
  })
})
const layerCount = computed(() => layerCells.value.filter(Boolean).length)

function focusBoard (): void {
  void nextTick(() => playArea.value!.focus({ preventScroll: true }))
}
function startAndFocus (): void {
  start()
  focusBoard()
}
function resume (): void {
  togglePause()
  focusBoard()
}
function turnView (direction: number): void {
  changeView(direction)
  focusBoard()
}

watch(() => game.value.status, status => {
  if (status === 'playing') focusBoard()
})

watch([game, view, layer], () => scene?.update(game.value, view.value, layer.value), { flush: 'post' })
watch(helpOpen, value => {
  if (value) helpDialog.value!.showModal()
  else helpDialog.value!.close()
})
onMounted(() => {
  try {
    scene = new GameScene(boardElement.value!, nextElement.value!)
    scene.update(game.value, view.value, layer.value)
  } catch (error) {
    renderError.value = '请启用浏览器硬件加速后重试。'
    console.error(error)
  }
})
onUnmounted(() => scene?.dispose())
</script>
