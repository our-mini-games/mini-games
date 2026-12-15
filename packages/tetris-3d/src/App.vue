<template>
  <main class="game-shell">
    <header class="game-header">
      <div class="heading">
        <a class="back-link" href="/mini-games/" aria-label="返回游戏合集">←</a>
        <h1>3D 俄罗斯方块</h1>
        <span class="board-size">6 × 6 × 20</span>
      </div>
      <button v-if="game.status === 'playing' || game.status === 'paused'" class="arcade-button pause-button" @pointerdown.prevent="togglePause" @click="keyboardAction($event, togglePause)">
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
          <button class="icon-button" aria-label="向左切换视角" @pointerdown.prevent="turnView(-1)" @click="keyboardAction($event, () => turnView(-1))">↶ <kbd>A</kbd></button>
          <div class="view-pips" :aria-label="`当前为第 ${view + 1} 个视角`"><i v-for="n in 4" :key="n" :class="{ active: view === n - 1 }" /></div>
          <button class="icon-button" aria-label="向右切换视角" @pointerdown.prevent="turnView(1)" @click="keyboardAction($event, () => turnView(1))"><kbd>D</kbd> ↷</button>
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
          <div class="layer-grid" role="img" :aria-label="`第 ${layer} 层，已填 ${layerCount} 格，共 36 格，落点 ${layerCells.filter(cell => cell.landing).length} 格`">
            <span v-for="(cell, i) in layerCells" :key="i" class="layer-cell" :class="{ filled: cell.filled, hole: !cell.filled && !cell.landing, landing: cell.landing }" />
          </div>
          <div class="layer-footer"><span><span class="filled-label">已填 </span>{{ layerCount }} / 36</span><span v-if="landingCells.length" class="landing-key"><i />落点 {{ landingRange }} 层</span><span v-else><i />空位</span></div>
          <div class="layer-selector"><label for="layer-range">查看层高</label><input id="layer-range" v-model.number="layer" type="range" min="1" max="20" aria-label="查看层高"><output for="layer-range">{{ layer }}</output></div>
          <p class="layer-tip"><kbd>[</kbd><kbd>]</kbd> 切换层高</p>
        </section>
      </aside>

      <section class="touch-controls" aria-label="触控操作">
        <div class="direction-pad" aria-label="沿当前视角移动">
          <button
            v-for="direction in directions" :key="direction.label"
            class="touch-button direction-button" :class="direction.className"
            :aria-label="direction.label" :disabled="game.status !== 'playing'"
            @pointerdown.prevent="pressMove($event, direction.dx, direction.dz)"
            @pointerup="releaseMove" @pointercancel="releaseMove" @lostpointercapture="releaseMove"
            @click="keyboardMove($event, direction.dx, direction.dz)"
          >{{ direction.symbol }}</button>
          <span aria-hidden="true">移动</span>
        </div>
        <div class="touch-actions">
          <button class="reverse-button" :aria-pressed="reverseRotation" :disabled="game.status !== 'playing'" @pointerdown.prevent="reverseRotation = !reverseRotation" @click="keyboardAction($event, () => { reverseRotation = !reverseRotation })">反向旋转 <span>{{ reverseRotation ? '开' : '关' }}</span></button>
          <div class="rotation-buttons">
            <button v-for="rotation in rotations" :key="rotation.key" class="touch-button" :disabled="game.status !== 'playing'" @pointerdown.prevent="rotatePiece(rotation.key, reverseRotation ? -1 : 1)" @click="keyboardAction($event, () => rotatePiece(rotation.key, reverseRotation ? -1 : 1))">{{ rotation.label }}</button>
          </div>
          <div class="drop-buttons">
            <button class="touch-button accelerate-button" :disabled="game.status !== 'playing'" @pointerdown.prevent="pressAccelerate" @pointerup="setAccelerated(false)" @pointercancel="setAccelerated(false)" @lostpointercapture="setAccelerated(false)" @click="keyboardAccelerate">按住加速</button>
            <button class="touch-button drop-button" :disabled="game.status !== 'playing'" @pointerdown.prevent="drop" @click="keyboardAction($event, drop)">落底 ↓</button>
          </div>
        </div>
      </section>
    </div>

    <footer class="keyboard-guide" aria-label="操作提示">
      <span><kbd>↑ ↓ ← →</kbd> 移动</span><span><kbd>Q W E</kbd> 三轴旋转 <small>Shift 反向</small></span>
      <span><kbd>S</kbd> 加速</span><span><kbd>空格</kbd> 落底</span>
      <button class="help-button" @click="openHelp">操作说明 <span>?</span></button>
    </footer>
    <dialog ref="helpDialog" class="help-dialog" @close="helpOpen = false">
      <button class="close-help icon-button" aria-label="关闭操作说明" @click="helpOpen = false">×</button>
      <h2>操作说明</h2>
      <p class="touch-help">方向按钮可长按连移。前后翻、左右翻、水平转对应三个旋转轴，方向跟随当前视角；打开“反向旋转”可反转方向。按住加速，松手停止；“落底”会立即锁定当前方块。</p>
      <p class="touch-help">弯箭头切换视角。俯视图的橙色格是落点，粉色格已落定；移动或旋转后会自动查看落点的最低层，也可拖动“查看层高”检查其他层。</p>
      <dl class="keyboard-help">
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
import { index, landingPiece, pieceCells, SHAPES } from './lib/game.js'
import GameScene from './lib/Scene.js'

const { game, view, layer, helpOpen, start, togglePause, changeView, openHelp, startMoving, stopMoving, rotatePiece, drop, setAccelerated } = useGame()
const playArea = ref<HTMLElement>()
const boardElement = ref<HTMLElement>()
const nextElement = ref<HTMLElement>()
const helpDialog = ref<HTMLDialogElement>()
const renderError = ref('')
const reverseRotation = ref(false)
const directions = [
  { label: '向前移动', symbol: '↑', className: 'move-forward', dx: 0, dz: -1 },
  { label: '向左移动', symbol: '←', className: 'move-left', dx: -1, dz: 0 },
  { label: '向右移动', symbol: '→', className: 'move-right', dx: 1, dz: 0 },
  { label: '向后移动', symbol: '↓', className: 'move-back', dx: 0, dz: 1 }
]
const rotations = [{ key: 'q', label: '前后翻' }, { key: 'w', label: '左右翻' }, { key: 'e', label: '水平转' }]
let movePointer: number | undefined
let scene: GameScene | undefined

const statusText = computed(() => ({ ready: '准备开始', playing: '游戏中', paused: '已暂停', finished: '本局结束' })[game.value.status])
const boardDescription = computed(() => {
  const active = game.value.active
  return active === null ? '本局结束，三维棋盘' : `三维棋盘，当前方块：${SHAPES[active.kind].name}，高度 ${active.position.y + 1}`
})
const landingCells = computed(() => {
  const { active, board, status } = game.value
  return active === null || status === 'ready' ? [] : pieceCells(landingPiece(board, active))
})
const landingRange = computed(() => {
  const heights = landingCells.value.map(cell => cell.y + 1)
  const bottom = Math.min(...heights)
  const top = Math.max(...heights)
  return bottom === top ? `${bottom}` : `${bottom}–${top}`
})
const layerCells = computed(() => {
  return Array.from({ length: 36 }, (_, i) => {
    let x = i % 6
    let z = Math.floor(i / 6)
    for (let turn = 0; turn < view.value; turn++) [x, z] = [z, 5 - x]
    return {
      filled: game.value.board[index(x, layer.value - 1, z)] !== 0,
      landing: landingCells.value.some(cell => cell.x === x && cell.y === layer.value - 1 && cell.z === z)
    }
  })
})
const layerCount = computed(() => layerCells.value.filter(cell => cell.filled).length)

watch([() => game.value.locks, () => landingCells.value.map(cell => `${cell.x},${cell.y},${cell.z}`).join('|')], () => {
  if (landingCells.value.length > 0) layer.value = Math.min(...landingCells.value.map(cell => cell.y)) + 1
})

function focusBoard (): void {
  void nextTick(() => playArea.value!.focus({ preventScroll: true }))
}
function startAndFocus (): void {
  reverseRotation.value = false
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

function keyboardAction (event: MouseEvent, action: () => void): void {
  if (event.detail === 0) action()
}

function pressMove (event: PointerEvent, dx: number, dz: number): void {
  movePointer = event.pointerId
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  startMoving(dx, dz)
}
function releaseMove (event: PointerEvent): void {
  if (event.pointerId !== movePointer) return
  movePointer = undefined
  stopMoving()
}
function keyboardMove (event: MouseEvent, dx: number, dz: number): void {
  if (event.detail !== 0) return
  startMoving(dx, dz)
  stopMoving()
}
function pressAccelerate (event: PointerEvent): void {
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  setAccelerated(true)
}
function keyboardAccelerate (event: MouseEvent): void {
  if (event.detail !== 0) return
  setAccelerated(true)
  setAccelerated(false)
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
