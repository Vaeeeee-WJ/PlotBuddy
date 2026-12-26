<script setup>
/**
 * 图片舞台：负责原图展示与框选交互。
 *  - 原图用 <img> 渲染；选区用绝对定位的 <div> 叠加层，全部基于 DOM/CSS，不使用 Canvas。
 *  - 所有鼠标/触控坐标先换算成相对图片的归一化坐标再交给 store，
 *    因此窗口大小、图片缩放都不会影响区域数据。
 *  - 使用 Pointer Events：鼠标、触控、触控笔共用一套逻辑。
 */
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import {
  normalizeRect,
  isRectUsable,
  toNormalized,
  toPixels,
  moveRect,
  resizeRect,
  clamp,
} from '../lib/geometry'

const props = defineProps({
  image: { type: Object, required: true }, // { url, width, height }
  regions: { type: Array, required: true },
  draft: { type: Object, default: null },
  activeIndex: { type: Number, default: -1 },
  colorOf: { type: Function, required: true },
  lineWidth: { type: Number, default: 2 },
  canDraw: { type: Boolean, default: true },
})

const emit = defineEmits([
  'draft', // (rect | null) 正在绘制
  'commit', // (rect) 绘制完成
  'select', // (index)
  'move-start', // (index)
  'move', // (index, rect)
  'move-end', // (index, rect)
  'resize', // ({ width, height }) 原图在舞台上的显示尺寸变化
])

const frameEl = ref(null) // 与图片同尺寸的容器（叠加层以此定位）

// 原图显示尺寸随窗口变化；父组件用它来决定局部放大检视器的宽度
let ro = null
onMounted(() => {
  ro = new ResizeObserver((entries) => {
    const r = entries[0].contentRect
    emit('resize', { width: r.width, height: r.height })
  })
  ro.observe(frameEl.value)
})
onBeforeUnmount(() => ro?.disconnect())

// ---- 坐标换算 ----

function pointFromEvent(e) {
  const r = frameEl.value.getBoundingClientRect()
  return toNormalized(e.clientX - r.left, e.clientY - r.top, r.width, r.height)
}

// ---- 绘制新区域 ----

let drawing = null // { start }

function onPointerDownBlank(e) {
  if (!props.canDraw) return
  if (e.button !== undefined && e.button !== 0) return
  if (e.target !== e.currentTarget) return // 只在空白处开始新绘制
  e.preventDefault()
  frameEl.value.setPointerCapture(e.pointerId)
  drawing = { start: pointFromEvent(e), id: e.pointerId }
  emit('draft', normalizeRect(drawing.start, drawing.start))
}

function onPointerMoveDraw(e) {
  if (!drawing || e.pointerId !== drawing.id) return
  emit('draft', normalizeRect(drawing.start, pointFromEvent(e)))
}

function onPointerUpDraw(e) {
  if (!drawing || e.pointerId !== drawing.id) return
  const rect = normalizeRect(drawing.start, pointFromEvent(e))
  drawing = null
  emit('draft', null)
  if (isRectUsable(rect)) emit('commit', rect)
}

// ---- 移动 / 缩放已有区域 ----

let dragging = null // { index, handle, startNorm, origRect, moved }

function onRegionPointerDown(e, index, handle = 'move') {
  if (e.button !== undefined && e.button !== 0) return
  e.preventDefault()
  e.stopPropagation()
  frameEl.value.setPointerCapture(e.pointerId)
  dragging = {
    index,
    handle,
    id: e.pointerId,
    start: pointFromEvent(e),
    orig: { ...props.regions[index] },
    moved: false,
  }
  emit('select', index)
  emit('move-start', index)
}

function onPointerMoveDrag(e) {
  if (!dragging || e.pointerId !== dragging.id) return
  const p = pointFromEvent(e)
  const dx = p.x - dragging.start.x
  const dy = p.y - dragging.start.y
  if (!dragging.moved && Math.hypot(dx, dy) < 0.002) return // 忽略抖动
  dragging.moved = true
  const next =
    dragging.handle === 'move'
      ? moveRect(dragging.orig, dx, dy)
      : resizeRect(dragging.orig, dragging.handle, dx, dy)
  emit('move', dragging.index, next)
}

function onPointerUpDrag(e) {
  if (!dragging || e.pointerId !== dragging.id) return
  const { index, orig, moved } = dragging
  const current = props.regions[index]
  dragging = null
  emit('move-end', index, moved ? current : null, orig)
}

// 将移动/缩放过程实时写回（由父组件用非历史方式更新）
function onPointerMove(e) {
  onPointerMoveDraw(e)
  onPointerMoveDrag(e)
}

function onPointerUp(e) {
  onPointerUpDraw(e)
  onPointerUpDrag(e)
}

// 取消绘制时清理
function onPointerCancel() {
  drawing = null
  dragging = null
  emit('draft', null)
}

// ---- 渲染辅助 ----

function styleOf(rect) {
  const r = frameEl.value?.getBoundingClientRect()
  const w = r?.width ?? props.image.width
  const h = r?.height ?? props.image.height
  const px = toPixels(rect, w, h)
  return {
    left: `${px.left}px`,
    top: `${px.top}px`,
    width: `${px.width}px`,
    height: `${px.height}px`,
  }
}

// 8 个缩放手柄
const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
const handlePos = {
  nw: '0 0', n: '50% 0', ne: '100% 0', e: '100% 50%',
  se: '100% 100%', s: '50% 100%', sw: '0 100%', w: '0 50%',
}

const borderW = computed(() => Math.max(1, Math.min(10, props.lineWidth)))

// 键盘微调激活区域（方向键 1px 等价于 0.2%）
function nudgeActive(dx, dy) {
  if (props.activeIndex < 0) return
  const r = props.regions[props.activeIndex]
  emit('move-start', props.activeIndex)
  emit('move', props.activeIndex, moveRect(r, dx, dy))
  emit('move-end', props.activeIndex, moveRect(r, dx, dy), r)
}

defineExpose({ nudgeActive, styleOf, clamp })
</script>

<template>
  <div
    ref="frameEl"
    class="stage-frame"
    :class="{ 'stage-frame--drawing': canDraw }"
    @pointerdown="onPointerDownBlank"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerCancel"
  >
    <img
      class="stage-frame__img"
      :src="image.url"
      :alt="`原图 ${image.width}×${image.height}`"
      draggable="false"
    />

    <!-- 已完成的区域 -->
    <div
      v-for="(region, i) in regions"
      :key="i"
      class="region"
      :class="{ 'region--active': i === activeIndex }"
      :style="{ ...styleOf(region), '--c': colorOf(i), '--lw': borderW + 'px' }"
      @pointerdown="onRegionPointerDown($event, i, 'move')"
    >
      <span class="region__badge">{{ i + 1 }}</span>
      <span
        v-for="h in HANDLES"
        :key="h"
        class="region__handle"
        :style="{ insetInlineStart: handlePos[h].split(' ')[0], top: handlePos[h].split(' ')[1] }"
        @pointerdown.stop="onRegionPointerDown($event, i, h)"
      />
    </div>

    <!-- 正在绘制的草稿区域 -->
    <div
      v-if="draft"
      class="region region--draft"
      :style="{ ...styleOf(draft), '--c': colorOf(regions.length), '--lw': borderW + 'px' }"
    />
  </div>
</template>

<style scoped>
.stage-frame {
  position: relative;
  display: inline-block;
  line-height: 0;
  user-select: none;
  touch-action: none; /* 触控拖拽时阻止页面滚动 */
  max-width: 100%;
}

.stage-frame--drawing {
  cursor: crosshair;
}

.stage-frame__img {
  max-width: 100%;
  max-height: 100%;
  height: auto;
  /* 关闭浏览器默认的插值，保留原图像素；放大子图在预览组件中另行处理 */
  image-rendering: auto;
  pointer-events: none;
}

.region {
  position: absolute;
  border: var(--lw) solid var(--c);
  background: color-mix(in srgb, var(--c) 12%, transparent);
  cursor: move;
  /* 锚点与边框清晰：用 box-shadow 做细白描边以在任何底色上可读 */
  outline: 1px solid rgba(255, 255, 255, 0.55);
  outline-offset: -1px;
  transition: background-color 100ms ease;
}

.region--active {
  background: color-mix(in srgb, var(--c) 20%, transparent);
}

.region--draft {
  pointer-events: none;
  background: color-mix(in srgb, var(--c) 10%, transparent);
}

.region__badge {
  position: absolute;
  top: calc(-1 * var(--lw));
  left: calc(-1 * var(--lw));
  transform: translateY(-100%);
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 3px 3px 3px 0;
  background: var(--c);
  color: #fff;
  font-size: 11px;
  font-weight: 600;
  line-height: 18px;
  text-align: center;
  letter-spacing: 0.02em;
  pointer-events: none;
}

.region__handle {
  position: absolute;
  width: 9px;
  height: 9px;
  margin: -5px 0 0 -5px;
  border: 1px solid var(--c);
  border-radius: 50%;
  background: #fff;
  opacity: 0;
  transition: opacity 120ms ease;
  cursor: nwse-resize;
}

.region--active .region__handle,
.region:hover .region__handle {
  opacity: 1;
}

.region__handle:nth-child(2),
.region__handle:nth-child(6) {
  cursor: ns-resize;
}
.region__handle:nth-child(4),
.region__handle:nth-child(8) {
  cursor: ew-resize;
}
.region__handle:nth-child(3),
.region__handle:nth-child(7) {
  cursor: nesw-resize;
}
</style>
