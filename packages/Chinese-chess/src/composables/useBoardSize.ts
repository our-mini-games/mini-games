import type { Ref } from 'vue'
import type { GameInterface } from 'chinese-chess-service'

// 引擎在 mount 时同时计算绘制和点击比例，旋转屏幕后需要同步更新两者。
export default function useBoardSize (
  container: Ref<HTMLElement | null>,
  game: Ref<GameInterface | null>,
  redraw: (board: GameInterface) => void
) {
  let observer: ResizeObserver
  onMounted(() => {
    const element = container.value!
    let width = element.clientWidth
    observer = new ResizeObserver(() => {
      if (width === element.clientWidth) return
      width = element.clientWidth
      const board = game.value!
      board.clearAll()
      board.destroy(element)
      board.mount(element)
      redraw(board)
    })
    observer.observe(element)
  })
  onBeforeUnmount(() => {
    observer.disconnect()
    game.value!.clearAll()
    game.value!.destroy(container.value!)
  })
}
