<script setup>
/**
 * 空状态：既是上传入口，也是产品的「自我说明」。
 * 中间的示意图用内联 SVG 画一张带 ROI 的曲线图 + 下方对齐的放大子图，
 * 让用户在上传之前就理解工具产出的样子。
 */
import { ref, onBeforeUnmount } from 'vue'
import { ACCEPT_ATTR } from '../lib/image'

const props = defineProps({
  error: { type: String, default: '' },
})

const emit = defineEmits(['files'])

const inputEl = ref(null)
const isOver = ref(false)
let dragDepth = 0

function pick() {
  inputEl.value?.click()
}

function onInput(e) {
  const files = Array.from(e.target.files ?? [])
  if (files.length) emit('files', files)
  e.target.value = '' // 允许再次选择同一文件
}

function onDragEnter(e) {
  e.preventDefault()
  dragDepth++
  isOver.value = true
}

function onDragOver(e) {
  e.preventDefault() // 允许 drop
}

function onDragLeave(e) {
  e.preventDefault()
  dragDepth = Math.max(0, dragDepth - 1)
  if (dragDepth === 0) isOver.value = false
}

function onDrop(e) {
  e.preventDefault()
  dragDepth = 0
  isOver.value = false
  const files = Array.from(e.dataTransfer?.files ?? []).filter((f) => f.type.startsWith('image/'))
  if (files.length) emit('files', files)
}

onBeforeUnmount(() => {
  dragDepth = 0
})
</script>

<template>
  <div
    class="dropzone"
    :class="{ 'dropzone--over': isOver }"
    role="button"
    tabindex="0"
    aria-label="选择或拖入图片"
    @click="pick"
    @keydown.enter.prevent="pick"
    @keydown.space.prevent="pick"
    @dragenter="onDragEnter"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <input
      ref="inputEl"
      type="file"
      class="visually-hidden"
      :accept="ACCEPT_ATTR"
      multiple
      @change="onInput"
    />

    <svg class="dropzone__figure" viewBox="0 0 360 230" aria-hidden="true">
      <!-- 原图框 -->
      <rect x="40" y="14" width="280" height="140" rx="2" class="dz-frame" />
      <!-- 坐标轴 -->
      <path d="M58 138V30M58 138H304" class="dz-axis" />
      <!-- 曲线 -->
      <path d="M58 120c30-6 40-40 70-44s46 30 76 18 52-50 100-52" class="dz-curve" />
      <path d="M58 128c36-4 44-20 70-26s40 12 74 6 58-30 102-28" class="dz-curve dz-curve--2" />
      <!-- 放大区域 -->
      <rect x="150" y="60" width="70" height="52" class="dz-roi" />
      <!-- 放大子图：与原图等宽、对齐 -->
      <rect x="40" y="172" width="280" height="44" class="dz-inset" />
      <path d="M44 206c22-2 30-26 50-30s24 18 44 10 34-24 60-24 46 10 122 14" class="dz-curve" />
      <path d="M44 212c24-2 32-12 52-16s24 12 46 6 36-14 62-12 50 6 116 8" class="dz-curve dz-curve--2" />
    </svg>

    <h2 class="dropzone__title">拖入一张论文插图</h2>
    <p class="dropzone__sub">或点击选择文件，支持 PNG、JPG、WebP；一次多选即可批量处理</p>
    <p v-if="error" class="dropzone__error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.dropzone {
  width: min(560px, 100%);
  padding: var(--space-8) var(--space-6) var(--space-6);
  border: 1.5px dashed var(--line-strong);
  border-radius: var(--radius-lg);
  background: var(--surface);
  text-align: center;
  cursor: pointer;
  transition: border-color 150ms ease, background-color 150ms ease;
}

.dropzone:hover,
.dropzone--over {
  border-color: var(--ink);
  background: var(--surface-2);
}

.dropzone__figure {
  width: 100%;
  max-width: 360px;
  margin: 0 auto var(--space-5);
  overflow: visible;
}

.dz-frame {
  fill: var(--surface-2);
  stroke: var(--line-strong);
  stroke-width: 1;
}

.dz-axis {
  fill: none;
  stroke: var(--ink-3);
  stroke-width: 1;
}

.dz-curve {
  fill: none;
  stroke: var(--ink-2);
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-dasharray: 1;
  animation: dz-draw 1.6s ease-out 200ms both;
}

.dz-curve--2 {
  stroke: var(--region-2);
  animation-delay: 420ms;
}

.dz-roi {
  fill: color-mix(in srgb, var(--region-1) 12%, transparent);
  stroke: var(--region-1);
  stroke-width: 2;
  animation: dz-fade 400ms ease-out 900ms both;
}

.dz-inset {
  fill: var(--surface);
  stroke: var(--region-1);
  stroke-width: 2;
  animation: dz-fade 400ms ease-out 1300ms both;
}

@keyframes dz-draw {
  from {
    stroke-dashoffset: 400;
    opacity: 0;
  }
  to {
    stroke-dashoffset: 0;
    opacity: 1;
  }
}

@keyframes dz-fade {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .dz-curve,
  .dz-roi,
  .dz-inset {
    animation: none;
  }
}

.dropzone__title {
  font-family: var(--font-display);
  font-size: var(--fs-xl);
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: var(--lh-tight);
}

.dropzone__sub {
  margin-top: var(--space-2);
  font-size: var(--fs-sm);
  color: var(--ink-2);
}

.dropzone__error {
  margin-top: var(--space-3);
  font-size: var(--fs-sm);
  color: var(--danger);
}
</style>
