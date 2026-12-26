import { computed, ref, watch } from 'vue'
import { DEFAULT_PARAMS, REGION_COLORS } from '../lib/geometry'
import { useHistory } from './useHistory'

/**
 * 编辑器状态：区域（归一化矩形）+ 参数。
 * 所有修改都经过这里，便于后续接入撤销/重做与预设模板。
 *
 * 与桌面版一致的规则：
 *  - 已框选数量达到「放大区域个数」后，继续拖拽不会创建新区域；
 *    需要先增大个数或删除某个区域。
 *  - 减小「个数」时，多余的区域从末尾移除。
 *  - 每个区域的颜色独立存储，默认取固定色板。
 */
export function createEditorState() {
  const history = useHistory({
    regions: [],
    params: { ...DEFAULT_PARAMS, colors: [...DEFAULT_PARAMS.colors] },
  })

  const state = history.present

  // 非历史的瞬态交互状态（用 ref，因为 reactive(null) 不会创建响应式代理）
  const draft = ref(null) // 正在拖拽绘制的区域
  const activeIndex = ref(-1) // 当前激活（键盘可操作）的区域

  const regions = computed(() => state.value.regions)
  const params = computed(() => state.value.params)

  const isFull = computed(() => regions.value.length >= params.value.regionCount)
  const remaining = computed(() => params.value.regionCount - regions.value.length)

  /** 下一个新区域应使用的颜色索引 = 当前区域数量 */
  const nextColor = computed(
    () => params.value.colors[regions.value.length] ?? REGION_COLORS[regions.value.length % 4],
  )

  function commitRegions(nextRegions) {
    history.commit({ ...state.value, regions: nextRegions })
  }

  function commitParams(patch) {
    history.commit({ ...state.value, params: { ...params.value, ...patch } })
  }

  // ---- 区域操作 ----

  function addRegion(rect) {
    if (isFull.value) return false
    commitRegions([...regions.value, { ...rect }])
    activeIndex.value = regions.value.length - 1
    return true
  }

  function removeRegion(index) {
    if (index < 0 || index >= regions.value.length) return
    commitRegions(regions.value.filter((_, i) => i !== index))
    if (activeIndex.value >= regions.value.length) activeIndex.value = regions.value.length - 1
  }

  function updateRegion(index, rect) {
    if (index < 0 || index >= regions.value.length) return
    const next = regions.value.slice()
    next[index] = { ...rect }
    commitRegions(next)
  }

  /**
   * 拖动过程中实时预览位置：直接改 present，不记录历史。
   * 调用方在拖动结束时用 finishRegionMove() 一次性提交。
   */
  function previewRegion(index, rect) {
    if (index < 0 || index >= regions.value.length) return
    const next = state.value.regions.slice()
    next[index] = { ...rect }
    state.value = { ...state.value, regions: next }
  }

  /** 结束拖动：若位置有变化则作为一条历史记录提交，否则恢复原位 */
  function finishRegionMove(index, finalRect, origRect) {
    if (!finalRect) return
    const cur = state.value.regions.slice()
    cur[index] = { ...origRect }
    state.value = { ...state.value, regions: cur }
    updateRegion(index, finalRect)
  }

  function clearRegions() {
    commitRegions([])
    activeIndex.value = -1
  }

  function setActive(index) {
    activeIndex.value = index
  }

  function colorOf(index) {
    return params.value.colors[index] ?? REGION_COLORS[index % 4]
  }

  // ---- 参数操作 ----

  function setRegionCount(n) {
    const count = Math.min(4, Math.max(1, Math.round(n)))
    if (count === params.value.regionCount) return
    // 减小个数时裁掉多余区域，保持「数量一致」
    const kept = regions.value.slice(0, count)
    history.commit({ ...state.value, regions: kept, params: { ...params.value, regionCount: count } })
    if (activeIndex.value >= kept.length) activeIndex.value = kept.length - 1
  }

  function setColor(index, hex) {
    const colors = params.value.colors.slice()
    colors[index] = hex
    commitParams({ colors })
  }

  function setParam(key, value) {
    commitParams({ [key]: value })
  }

  function setLivePreview(on) {
    // 预览开关不参与撤销历史
    history.replace({ ...state.value, params: { ...params.value, livePreview: on } })
  }

  function undo() {
    history.undo()
    if (activeIndex.value >= regions.value.length) activeIndex.value = regions.value.length - 1
  }
  function redo() {
    history.redo()
    if (activeIndex.value >= regions.value.length) activeIndex.value = regions.value.length - 1
  }

  /** 换新图：清空区域与历史，保留参数 */
  function resetForNewImage() {
    draft.value = null
    activeIndex.value = -1
    history.reset({ regions: [], params: { ...params.value, colors: [...params.value.colors] } })
  }

  // 当前区域变化时保证 activeIndex 合法
  watch(regions, (r) => {
    if (activeIndex.value >= r.length) activeIndex.value = r.length - 1
  })

  return {
    regions,
    params,
    draft,
    activeIndex,
    isFull,
    remaining,
    nextColor,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    addRegion,
    removeRegion,
    updateRegion,
    previewRegion,
    finishRegionMove,
    clearRegions,
    setActive,
    colorOf,
    setRegionCount,
    setColor,
    setParam,
    setLivePreview,
    undo,
    redo,
    resetForNewImage,
  }
}
