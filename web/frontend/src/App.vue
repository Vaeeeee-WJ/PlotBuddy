<script setup>
/**
 * 应用外壳：头部（品牌 / 隐私说明 / 主题切换）、工作区（编辑舞台 + 预览 + 参数面板）、状态栏。
 * 快捷键：
 *   Ctrl+Z / Ctrl+Shift+Z  撤销 / 重做
 *   R                       清空框选
 *   1–4                     激活对应区域
 *   Delete / Backspace      删除激活区域
 *   方向键                   微调激活区域
 *   Enter                   导出（预览为「全部」时导出全部）
 */
import { computed, ref, onMounted, onBeforeUnmount, watch, toRaw } from 'vue'
import ImageStage from './components/ImageStage.vue'
import PreviewCanvas from './components/PreviewCanvas.vue'
import ZoomInspector from './components/ZoomInspector.vue'
import DropZone from './components/DropZone.vue'
import ParamPanel from './components/ParamPanel.vue'
import { createEditorState } from './composables/useEditor'
import { loadImageFile, revokeImage, validateImageFile, formatBytes } from './lib/image'
import {
  figureToSvg,
  imageDataUrl,
  rasterizeSvg,
  exportFilename,
  formatTimestamp,
  downloadBlob,
} from './lib/export'

// ---- 主题 ----
const theme = ref(localStorage.getItem('pb-theme') || 'light')
watch(
  theme,
  (t) => {
    document.documentElement.dataset.theme = t
    localStorage.setItem('pb-theme', t)
  },
  { immediate: true },
)
function toggleTheme() {
  theme.value = theme.value === 'dark' ? 'light' : 'dark'
}

// ---- 编辑器状态 ----
const editor = createEditorState()

// ---- 图片（第一张为当前编辑图，其余为批量处理） ----
const images = ref([]) // [{ id, url, width, height, name, size }]
const currentIndex = ref(0)
const image = computed(() => images.value[currentIndex.value] ?? null)
const batchCount = computed(() => images.value.length)
const loadError = ref('')
const previewMode = ref('single') // single | batch
let imageSeq = 0

async function loadFiles(files) {
  const loaded = []
  let firstError = ''
  for (const file of files) {
    const check = validateImageFile(file)
    if (!check.ok) {
      firstError ||= `${file.name ?? '文件'}：${check.reason}`
      continue
    }
    try {
      const img = await loadImageFile(file)
      imageSeq += 1
      loaded.push({ ...img, id: imageSeq })
    } catch (err) {
      firstError ||= `${file.name}：${err.message}`
    }
  }
  return { loaded, firstError }
}

async function handleFiles(files) {
  const list = Array.from(files ?? []).filter((f) => f && f.type?.startsWith('image/'))
  if (!list.length) return
  const { loaded, firstError } = await loadFiles(list)
  loadError.value = firstError
  if (!loaded.length) return

  if (!images.value.length) {
    // 第一张图：作为当前编辑图；多选时其余的进入批量
    images.value = loaded
    currentIndex.value = 0
    previewMode.value = loaded.length > 1 ? 'batch' : 'single'
    editor.resetForNewImage()
  } else {
    // 已有图片：追加到批量，区域与样式保持不变
    images.value.push(...loaded)
    previewMode.value = 'batch'
  }
}

function selectImage(index) {
  if (index < 0 || index >= images.value.length) return
  currentIndex.value = index
}

function removeImage(index) {
  if (index < 0 || index >= images.value.length) return
  revokeImage(images.value[index])
  images.value.splice(index, 1)
  if (!images.value.length) {
    clearImages()
    return
  }
  if (currentIndex.value >= images.value.length) currentIndex.value = images.value.length - 1
  if (images.value.length === 1) previewMode.value = 'single'
}

function clearImages() {
  for (const img of images.value) revokeImage(img)
  images.value = []
  currentIndex.value = 0
  previewMode.value = 'single'
  loadError.value = ''
  editor.resetForNewImage()
}

// ---- 舞台事件 ----
function onCommit(rect) {
  editor.addRegion(rect)
}

// 拖动已有区域：过程中只预览（不入历史），结束时由 store 一次性提交
function onMoveStart(index) {
  editor.setActive(index)
}
function onMove(index, rect) {
  editor.previewRegion(index, rect)
}
function onMoveEnd(index, finalRect, origRect) {
  editor.finishRegionMove(index, finalRect, origRect)
}

// ---- 局部放大检视器 ----
const stageDisplay = ref({ width: 0, height: 0 })
const inspectorTarget = computed(() => {
  const d = editor.draft.value
  if (d) return { rect: d, index: editor.regions.value.length }
  const i = editor.activeIndex.value
  if (i >= 0) return { rect: editor.regions.value[i], index: i }
  const n = editor.regions.value.length
  return n ? { rect: editor.regions.value[n - 1], index: n - 1 } : null
})

// ---- 预览可用空间（用于整体缩放） ----
const previewBox = ref(null)
const previewAvail = ref({ width: 800, height: 600 })
let ro = null
watch(
  previewBox,
  (el, prev) => {
    if (!ro) ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect
      previewAvail.value = { width: Math.max(100, r.width - 32), height: Math.max(100, r.height - 32) }
    })
    if (prev) ro.unobserve(prev)
    if (el) ro.observe(el)
  },
  { immediate: true },
)
onBeforeUnmount(() => ro?.disconnect())

// ---- 导出（选项不参与撤销历史） ----
const exportScale = ref(1) // 1 | 2 | 3
const exporting = ref(false)
const exportError = ref('')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * 依次导出列表中的图片：每张都用当前的 regions/params 重新生成 SVG 模型，
 * 与预览同源（buildFigureModel），因此排列、间距、线宽、倍率、颜色、标注天然一致。
 * SVG 只作为中间产物在浏览器内光栅化成 PNG，不对外输出。
 */
async function exportImages(list) {
  const items = list.map(toRaw)
  if (!items.length || exporting.value) return
  exporting.value = true
  exportError.value = ''
  const ts = formatTimestamp(new Date())
  try {
    for (let i = 0; i < items.length; i++) {
      const img = items[i]
      const dataUrl = await imageDataUrl(img)
      const { svg, width, height } = figureToSvg({
        image: { ...img, dataUrl },
        regions: toRaw(editor.regions.value),
        params: toRaw(editor.params.value),
        colorOf: editor.colorOf,
        scale: exportScale.value,
      })
      const blob = await rasterizeSvg(svg, width, height)
      downloadBlob(blob, exportFilename(i + 1, ts))
      // 批量时稍作停顿，给浏览器的下载管理器留出登记每个文件的时间
      if (i < items.length - 1) await sleep(400)
    }
  } catch (err) {
    exportError.value = `导出失败：${err.message ?? err}`
  } finally {
    exporting.value = false
  }
}

/** 与预览范围一致：预览显示「全部 n 张」时导出全部，否则只导出当前图 */
function onExport() {
  if (!image.value) return
  const all = previewMode.value === 'batch' && batchCount.value > 1
  exportImages(all ? images.value : [image.value])
}

function onExportAll() {
  exportImages(images.value)
}

// ---- 快捷键 ----
function isTypingTarget(t) {
  const tag = t?.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t?.isContentEditable
}

function onKeyDown(e) {
  if (isTypingTarget(e.target)) return
  const mod = e.ctrlKey || e.metaKey

  if (mod && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    if (e.shiftKey) editor.redo()
    else editor.undo()
    return
  }
  if (mod) return

  if (e.key === 'Enter') {
    // 焦点在按钮/链接上时交给原生行为，避免与其点击重复触发
    if (e.target.closest?.('button, a')) return
    if (image.value && !exporting.value) {
      e.preventDefault()
      onExport()
    }
    return
  }

  if (e.key === 'r' || e.key === 'R') {
    if (editor.regions.value.length) {
      e.preventDefault()
      editor.clearRegions()
    }
    return
  }
  if (/^[1-4]$/.test(e.key)) {
    const i = Number(e.key) - 1
    if (i < editor.regions.value.length) editor.setActive(i)
    return
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (editor.activeIndex.value >= 0) {
      e.preventDefault()
      editor.removeRegion(editor.activeIndex.value)
    }
    return
  }
  const nudge = { ArrowLeft: [-0.002, 0], ArrowRight: [0.002, 0], ArrowUp: [0, -0.002], ArrowDown: [0, 0.002] }
  if (nudge[e.key] && editor.activeIndex.value >= 0) {
    e.preventDefault()
    const i = editor.activeIndex.value
    const orig = { ...editor.regions.value[i] }
    onMoveStart(i)
    onMove(i, { ...orig, x: orig.x + nudge[e.key][0], y: orig.y + nudge[e.key][1] })
    onMoveEnd(i, editor.regions.value[i], orig)
  }
}

onMounted(() => window.addEventListener('keydown', onKeyDown))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
  for (const img of images.value) revokeImage(img)
})

// ---- 状态栏文案 ----
const status = computed(() => {
  const n = editor.regions.value.length
  const total = editor.params.value.regionCount
  if (!image.value) return { text: '等待图片', warn: false }
  const suffix = batchCount.value > 1 ? `，批量 ${batchCount.value} 张图片同步生效` : ''
  if (editor.isFull.value) {
    return n === total
      ? { text: `已框选 ${n}/${total} 个区域，中间即为最终效果${suffix}。按 Enter 或在右侧「导出」保存`, warn: false }
      : { text: '已达区域上限：增大「放大区域个数」或删除一个区域后再框选', warn: true }
  }
  return { text: `在左侧图片上拖拽框选区域 ${n + 1} / ${total}${suffix}`, warn: false }
})
</script>

<template>
  <div class="app">
    <header class="header">
      <div class="header__brand">
        <span class="wordmark">PlotBuddy</span>
        <span class="header__privacy">本地处理，图片不上传</span>
      </div>
      <div class="header__actions">
        <button v-if="image" type="button" class="btn btn--ghost btn--sm" @click="clearImages">
          清空图片
        </button>
        <button
          type="button"
          class="btn btn--icon"
          :aria-label="theme === 'dark' ? '切换到浅色主题' : '切换到暗色主题'"
          :title="theme === 'dark' ? '浅色主题' : '暗色主题'"
          @click="toggleTheme"
        >
          <svg v-if="theme === 'dark'" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </svg>
          <svg v-else width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
            <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
          </svg>
        </button>
      </div>
    </header>

    <main class="workspace" :class="{ 'workspace--has-image': image }">
      <!-- 左：可交互的编辑舞台 + 局部放大 -->
      <section class="stage" aria-label="编辑区域">
        <div v-if="!image" class="stage__scroll stage__scroll--full">
          <DropZone :error="loadError" @files="handleFiles" />
        </div>

        <template v-else>
          <div class="stage__label">
            原图 <span>拖拽框选</span>
            <span v-if="batchCount > 1" class="stage__label-meta">
              第 {{ currentIndex + 1 }} / {{ batchCount }} 张 · {{ image.name }}
            </span>
          </div>
          <div class="stage__scroll">
            <ImageStage
              :image="image"
              :regions="editor.regions.value"
              :draft="editor.draft.value"
              :active-index="editor.activeIndex.value"
              :color-of="editor.colorOf"
              :line-width="editor.params.value.lineWidth"
              :can-draw="!editor.isFull.value"
              @draft="editor.draft.value = $event"
              @commit="onCommit"
              @select="editor.setActive"
              @move-start="onMoveStart"
              @move="onMove"
              @move-end="onMoveEnd"
              @resize="stageDisplay = $event"
            />
          </div>
          <ZoomInspector
            :image="image"
            :rect="inspectorTarget?.rect ?? null"
            :index="inspectorTarget?.index ?? -1"
            :color="inspectorTarget ? editor.colorOf(inspectorTarget.index) : '#E53935'"
            :line-width="editor.params.value.lineWidth"
            :display-width="stageDisplay.width"
          />
        </template>
      </section>

      <!-- 中：实时效果 -->
      <section v-if="image" ref="previewBox" class="preview-pane" aria-label="实时预览">
        <div class="stage__label stage__label--head">
          <span class="stage__label-main">效果预览 <span>随参数实时更新</span></span>
          <div v-if="batchCount > 1" class="segmented segmented--sm" role="group" aria-label="预览范围">
            <button
              type="button"
              class="segmented__btn"
              :aria-pressed="previewMode === 'single'"
              @click="previewMode = 'single'"
            >
              当前图
            </button>
            <button
              type="button"
              class="segmented__btn"
              :aria-pressed="previewMode === 'batch'"
              @click="previewMode = 'batch'"
            >
              全部 {{ batchCount }} 张
            </button>
          </div>
        </div>
        <div
          class="preview-pane__body"
          :class="{ 'preview-pane__body--batch': previewMode === 'batch' && batchCount > 1 }"
        >
          <template v-if="editor.params.value.livePreview">
            <PreviewCanvas
              v-if="previewMode === 'single' || batchCount <= 1"
              :key="image.id"
              :image="image"
              :regions="editor.regions.value"
              :params="editor.params.value"
              :color-of="editor.colorOf"
              :avail-width="previewAvail.width"
            />
            <template v-else>
              <PreviewCanvas
                v-for="img in images"
                :key="img.id"
                class="batch__row"
                :image="img"
                :regions="editor.regions.value"
                :params="editor.params.value"
                :color-of="editor.colorOf"
                :avail-width="previewAvail.width"
              />
            </template>
          </template>
          <div v-else class="preview-pane__off">
            <p>实时预览已关闭</p>
            <p class="preview-pane__hint">在右侧参数面板中重新开启</p>
          </div>
        </div>
      </section>

      <ParamPanel
        :params="editor.params.value"
        :regions="editor.regions.value"
        :image="image"
        :images="images"
        :current-index="currentIndex"
        :has-image="!!image"
        :can-undo="editor.canUndo.value"
        :can-redo="editor.canRedo.value"
        :export-scale="exportScale"
        :exporting="exporting"
        :export-error="exportError"
        @update:region-count="editor.setRegionCount"
        @update:line-width="editor.setParam('lineWidth', $event)"
        @update:direction="editor.setParam('direction', $event)"
        @update:gap="editor.setParam('gap', $event)"
        @update:strip-gap="editor.setParam('stripGap', $event)"
        @update:labels="editor.setParam('labels', $event)"
        @update:label-style="editor.setParam('labelStyle', $event)"
        @update:label-color="editor.setParam('labelColor', $event)"
        @update:live-preview="editor.setLivePreview"
        @update:export-scale="exportScale = $event"
        @set-color="editor.setColor"
        @remove-region="editor.removeRegion"
        @clear="editor.clearRegions"
        @undo="editor.undo"
        @redo="editor.redo"
        @add-images="handleFiles"
        @select-image="selectImage"
        @remove-image="removeImage"
        @export="onExport"
        @export-all="onExportAll"
      />
    </main>

    <footer class="statusbar">
      <span class="statusbar__msg" :class="{ 'statusbar__msg--warn': status.warn }" role="status" aria-live="polite">
        {{ status.text }}
        <template v-if="image">
          <span class="statusbar__meta">
            {{ image.width }}×{{ image.height }} · {{ formatBytes(image.size) }}
          </span>
        </template>
      </span>
      <span class="statusbar__keys">
        <span><kbd class="key">1</kbd>–<kbd class="key">4</kbd> 选择区域</span>
        <span><kbd class="key">R</kbd> 清空</span>
        <span><kbd class="key">Ctrl</kbd><kbd class="key">Z</kbd> 撤销</span>
        <span><kbd class="key">Del</kbd> 删除</span>
        <span v-if="image"><kbd class="key">Enter</kbd> 导出</span>
      </span>
    </footer>
  </div>
</template>

<style scoped>
.statusbar__meta {
  margin-left: var(--space-3);
  color: var(--ink-3);
}
</style>
