import { ref, shallowRef, computed } from 'vue'

/**
 * 极简撤销/重做：以快照为单位。
 * 每次用户「完成一个动作」时调用 commit()（而非拖动过程中每帧），
 * 这样一次拖拽只占一个历史记录。
 */

/**
 * 深拷贝一份脱离响应式系统的普通对象。
 * 状态里全是 JSON 可表达的值（数字/字符串/数组），所以用 JSON 往返即可，
 * 同时彻底剥离嵌套的 reactive Proxy —— structuredClone 无法克隆 Proxy。
 */
function snapshot(value) {
  return JSON.parse(JSON.stringify(value))
}

export function useHistory(initial, { limit = 60 } = {}) {
  const present = ref(snapshot(initial))
  // 初始状态入栈作为历史起点，这样用户的第一次修改也可以被撤销
  const undoStack = shallowRef([snapshot(initial)])
  const redoStack = shallowRef([])

  // 栈底是初始状态快照，只有超过它才有可撤销的修改
  const canUndo = computed(() => undoStack.value.length > 1)
  const canRedo = computed(() => redoStack.value.length > 0)

  /** 用新的状态替换当前状态并记录历史 */
  function commit(next) {
    // 最多保留 limit 条历史（含栈底的初始状态）
    undoStack.value = [...undoStack.value.slice(-(limit - 1)), snapshot(present.value)]
    redoStack.value = []
    present.value = snapshot(next)
  }

  /** 不记录历史地覆盖当前状态（用于程序化重置等） */
  function replace(next) {
    present.value = snapshot(next)
  }

  function undo() {
    const stack = undoStack.value
    if (!stack.length) return
    const prev = stack[stack.length - 1]
    undoStack.value = stack.slice(0, -1)
    redoStack.value = [...redoStack.value, snapshot(present.value)]
    present.value = prev
  }

  function redo() {
    const stack = redoStack.value
    if (!stack.length) return
    const next = stack[stack.length - 1]
    redoStack.value = stack.slice(0, -1)
    undoStack.value = [...undoStack.value, snapshot(present.value)]
    present.value = next
  }

  function reset(state) {
    undoStack.value = [snapshot(state)]
    redoStack.value = []
    present.value = snapshot(state)
  }

  return { present, canUndo, canRedo, commit, replace, undo, redo, reset }
}
