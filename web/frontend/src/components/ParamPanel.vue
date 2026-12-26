<script setup>
/**
 * 参数面板：与桌面版「参数设置」对话框一一对应，但改为常驻侧栏、实时生效。
 * 布局用分隔线分组，不用卡片；数字用等宽字距便于扫读。
 */
import { computed, ref } from 'vue'
import Stepper from './ui/Stepper.vue'
import SliderField from './ui/SliderField.vue'
import { REGION_COLORS } from '../lib/geometry'
import { ACCEPT_ATTR } from '../lib/image'
import { LABEL_STYLES } from '../lib/labels'

const props = defineProps({
  params: { type: Object, required: true },
  regions: { type: Array, required: true },
  image: { type: Object, default: null }, // { width, height } 用于确定间距滑块范围
  /** 批量处理中的全部图片 [{ id, url, name, size, width, height }] */
  images: { type: Array, default: () => [] },
  currentIndex: { type: Number, default: 0 },
  hasImage: { type: Boolean, default: false },
  canUndo: { type: Boolean, default: false },
  canRedo: { type: Boolean, default: false },
  // 导出选项（不参与撤销历史）
  exportScale: { type: Number, default: 1 },
  exporting: { type: Boolean, default: false },
  exportError: { type: String, default: '' },
})

const emit = defineEmits([
  'update:regionCount',
  'update:lineWidth',
  'update:direction',
  'update:gap',
  'update:stripGap',
  'update:labels',
  'update:labelStyle',
  'update:labelColor',
  'update:livePreview',
  'set-color',
  'remove-region',
  'clear',
  'undo',
  'redo',
  'add-images', // (File[])
  'select-image', // (index)
  'remove-image', // (index)
  'update:exportScale',
  'export', // 导出当前图（批量预览时为全部）
  'export-all', // 导出全部
])

const DIRECTIONS = [
  { value: 'down', label: '下' },
  { value: 'up', label: '上' },
  { value: 'left', label: '左' },
  { value: 'right', label: '右' },
]

const SCALES = [1, 2, 3]

// 只有一个子图时没有「之间」的间距可言
const gapDisabled = computed(() => props.regions.length <= 1)

// 间距以原图像素为单位：范围随图片尺寸变化，保证滑块在任何尺寸的图上都有意义
const gapMax = computed(() => (props.image ? Math.max(40, Math.round(props.image.width / 4)) : 120))
const stripGapMax = computed(() => (props.image ? Math.max(40, Math.round(props.image.height / 2)) : 160))

const colorRows = computed(() => {
  const n = Math.max(props.params.regionCount, 1)
  return Array.from({ length: n }, (_, i) => ({
    index: i,
    color: props.params.colors[i] ?? REGION_COLORS[i % 4],
    hasRegion: i < props.regions.length,
  }))
})

const batchCount = computed(() => props.images.length)
const exportButtonText = computed(() => (props.exporting ? '正在导出…' : '导出 PNG'))

// ---- 批量 ----
const batchInput = ref(null)
function pickImages() {
  batchInput.value?.click()
}
function onBatchInput(e) {
  const files = Array.from(e.target.files ?? [])
  if (files.length) emit('add-images', files)
  e.target.value = ''
}
</script>

<template>
  <aside class="panel" aria-label="参数面板">
    <section class="panel__section">
      <h3 class="panel__title">区域</h3>
      <div class="stack">
        <Stepper
          label="放大区域个数"
          :model-value="params.regionCount"
          :min="1"
          :max="4"
          @update:model-value="emit('update:regionCount', $event)"
        />

        <ul v-if="regions.length" class="region-list" aria-label="已框选的区域">
          <li v-for="(region, i) in regions" :key="i" class="region-list__item">
            <span class="region-list__dot" :style="{ background: params.colors[i] ?? REGION_COLORS[i % 4] }" />
            <span class="region-list__name">区域 {{ i + 1 }}</span>
            <span class="region-list__size">
              {{ Math.round(region.w * 100) }}% × {{ Math.round(region.h * 100) }}%
            </span>
            <button
              type="button"
              class="btn btn--ghost btn--sm"
              :aria-label="`删除区域 ${i + 1}`"
              @click="emit('remove-region', i)"
            >
              删除
            </button>
          </li>
        </ul>
        <p v-else class="panel__empty">
          {{ hasImage ? '在图片上拖拽框选第一个区域' : '上传图片后即可框选' }}
        </p>

        <div class="row">
          <button type="button" class="btn btn--ghost btn--sm" :disabled="!canUndo" @click="emit('undo')">
            撤销 <kbd>Ctrl Z</kbd>
          </button>
          <button type="button" class="btn btn--ghost btn--sm" :disabled="!canRedo" @click="emit('redo')">
            重做 <kbd>Ctrl ⇧ Z</kbd>
          </button>
          <button
            type="button"
            class="btn btn--ghost btn--sm"
            :disabled="!regions.length"
            @click="emit('clear')"
          >
            清空区域
          </button>
        </div>
      </div>
    </section>

    <section class="panel__section">
      <h3 class="panel__title">样式</h3>
      <div class="stack">
        <Stepper
          label="边框线宽"
          :model-value="params.lineWidth"
          :min="1"
          :max="10"
          @update:model-value="emit('update:lineWidth', $event)"
        />

        <div class="field">
          <span class="field__label">子图排列</span>
          <div class="segmented" role="group" aria-label="子图排列方向">
            <button
              v-for="d in DIRECTIONS"
              :key="d.value"
              type="button"
              class="segmented__btn"
              :aria-pressed="params.direction === d.value"
              @click="emit('update:direction', d.value)"
            >
              {{ d.label }}
            </button>
          </div>
          <p class="field__hint">子图条与原图对齐；间距越大，子图的放大倍率越低</p>
        </div>

        <SliderField
          label="子图间距"
          :model-value="params.gap"
          :min="0"
          :max="gapMax"
          unit=" px"
          :disabled="gapDisabled"
          @update:model-value="emit('update:gap', $event)"
        />

        <SliderField
          label="子图与原图间距"
          :model-value="params.stripGap"
          :min="0"
          :max="stripGapMax"
          unit=" px"
          @update:model-value="emit('update:stripGap', $event)"
        />
        <p class="panel__empty panel__empty--tight">间距、线宽均按原图像素计，导出时与预览比例一致</p>
      </div>
    </section>

    <section class="panel__section">
      <div class="panel__head">
        <h3 class="panel__title">标注</h3>
        <label class="toggle">
          <input
            type="checkbox"
            :checked="params.labels"
            aria-label="编号标注"
            @change="emit('update:labels', $event.target.checked)"
          />
          <span class="toggle__track"><span class="toggle__thumb" /></span>
        </label>
      </div>
      <div v-if="params.labels" class="stack">
        <div class="field">
          <span class="field__label">样式</span>
          <div class="segmented" role="group" aria-label="标注样式">
            <button
              v-for="st in LABEL_STYLES"
              :key="st.value"
              type="button"
              class="segmented__btn segmented__btn--serif"
              :aria-pressed="params.labelStyle === st.value"
              @click="emit('update:labelStyle', st.value)"
            >
              {{ st.label }}
            </button>
          </div>
        </div>
        <div class="color-row">
          <label class="swatch" :style="{ '--swatch-color': params.labelColor }" title="标注颜色">
            <input
              type="color"
              :value="params.labelColor"
              aria-label="标注颜色"
              @input="emit('update:labelColor', $event.target.value)"
            />
          </label>
          <span class="color-row__name">文字颜色</span>
          <span class="color-row__hex">{{ params.labelColor.toUpperCase() }}</span>
        </div>
        <p class="panel__empty panel__empty--tight">原图与各子图的左上角依次编号，Times New Roman，字号随图自适应</p>
      </div>
    </section>

    <section v-if="hasImage" class="panel__section">
      <h3 class="panel__title">批量处理</h3>
      <div class="stack">
        <p class="panel__empty panel__empty--tight">
          <template v-if="batchCount > 1">
            {{ batchCount }} 张图片共用同一组区域与样式。点选一张可在左侧查看和调整。
          </template>
          <template v-else>添加更多图片，自动套用当前的区域与样式。</template>
        </p>

        <ul v-if="batchCount > 1" class="batch-list" aria-label="批量图片">
          <li
            v-for="(img, i) in images"
            :key="img.id"
            class="batch-list__item"
            :class="{ 'batch-list__item--current': i === currentIndex }"
          >
            <button type="button" class="batch-list__pick" :title="img.name" @click="emit('select-image', i)">
              <img class="batch-list__thumb" :src="img.url" alt="" draggable="false" />
              <span class="batch-list__name">{{ img.name }}</span>
              <span class="batch-list__size">{{ img.width }}×{{ img.height }}</span>
            </button>
            <button
              type="button"
              class="btn btn--ghost btn--sm"
              :aria-label="`移除 ${img.name}`"
              @click="emit('remove-image', i)"
            >
              移除
            </button>
          </li>
        </ul>

        <div class="row">
          <button type="button" class="btn btn--sm" @click="pickImages">添加图片</button>
          <input
            ref="batchInput"
            type="file"
            class="visually-hidden"
            :accept="ACCEPT_ATTR"
            multiple
            @change="onBatchInput"
          />
        </div>
      </div>
    </section>

    <section class="panel__section">
      <h3 class="panel__title">颜色</h3>
      <ul class="stack stack--tight">
        <li v-for="row in colorRows" :key="row.index" class="color-row">
          <label class="swatch" :style="{ '--swatch-color': row.color }" :title="`区域 ${row.index + 1} 颜色`">
            <input
              type="color"
              :value="row.color"
              :aria-label="`区域 ${row.index + 1} 颜色`"
              @input="emit('set-color', row.index, $event.target.value)"
            />
          </label>
          <span class="color-row__name">区域 {{ row.index + 1 }}</span>
          <span class="color-row__hex">{{ row.color.toUpperCase() }}</span>
        </li>
      </ul>
    </section>

    <section class="panel__section">
      <div class="field">
        <span class="field__label">实时预览</span>
        <label class="toggle">
          <input
            type="checkbox"
            :checked="params.livePreview"
            @change="emit('update:livePreview', $event.target.checked)"
          />
          <span class="toggle__track"><span class="toggle__thumb" /></span>
        </label>
      </div>
    </section>

    <!-- 导出：吸底常驻，参数再长也不用滚动就能找到主操作 -->
    <section v-if="hasImage" class="panel__section panel__export" aria-label="导出">
      <div class="export-options">
        <span class="field__label">分辨率</span>
        <div
          class="segmented"
          role="group"
          aria-label="导出分辨率"
          title="1× 为原图分辨率；要更清晰的效果图时选 2× 或 3×"
        >
          <button
            v-for="sc in SCALES"
            :key="sc"
            type="button"
            class="segmented__btn"
            :aria-pressed="exportScale === sc"
            @click="emit('update:exportScale', sc)"
          >
            {{ sc }}×
          </button>
        </div>
      </div>
      <div class="row row--export">
        <button type="button" class="btn btn--primary btn--grow" :disabled="exporting" @click="emit('export')">
          {{ exportButtonText }} <kbd>Enter</kbd>
        </button>
        <button
          v-if="batchCount > 1"
          type="button"
          class="btn"
          :disabled="exporting"
          @click="emit('export-all')"
        >
          导出全部 {{ batchCount }} 张
        </button>
      </div>
      <p v-if="exportError" class="panel__error" role="alert">{{ exportError }}</p>
    </section>
  </aside>
</template>

<style scoped>
.row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

/* 导出栏吸底：面板内容再长，主操作也始终可见 */
.panel__export {
  position: sticky;
  bottom: 0;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-5);
  background: var(--surface);
  border-top: 1px solid var(--line);
  border-bottom: 0;
}

.export-options {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.export-options .segmented {
  flex-shrink: 0;
}

.row--export {
  flex-wrap: nowrap;
}

.btn--grow {
  flex: 1 1 auto;
}

/* 标题行右侧放开关（标注）；开关关闭、下方无内容时去掉底部间距 */
.panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  margin-bottom: var(--space-4);
}

.panel__head .panel__title {
  margin-bottom: 0;
}

.panel__head:last-child {
  margin-bottom: 0;
}

.panel__empty {
  font-size: var(--fs-sm);
  color: var(--ink-3);
  padding: var(--space-3) 0;
}

.panel__empty--tight {
  padding: 0;
  line-height: var(--lh-body);
}

.panel__error {
  font-size: var(--fs-sm);
  color: var(--danger);
}

.region-list,
.batch-list {
  list-style: none;
  margin: 0;
  padding: 0;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  overflow: hidden;
}

.region-list__item,
.batch-list__item {
  display: grid;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border-bottom: 1px solid var(--line);
}

.region-list__item:last-child,
.batch-list__item:last-child {
  border-bottom: 0;
}

.region-list__item {
  grid-template-columns: auto auto 1fr auto;
}

.region-list__dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.region-list__name,
.color-row__name,
.batch-list__name {
  font-size: var(--fs-sm);
}

.region-list__size,
.color-row__hex,
.batch-list__size {
  font-size: var(--fs-xs);
  color: var(--ink-3);
  font-variant-numeric: tabular-nums;
}

.color-row {
  display: grid;
  grid-template-columns: auto auto 1fr;
  align-items: center;
  gap: var(--space-3);
  min-height: 32px;
}

.segmented__btn--serif {
  font-family: 'Times New Roman', Times, serif;
  font-size: var(--fs-sm);
}

/* 批量列表：缩略图 + 文件名 + 尺寸；当前项用左侧色条标出 */
.batch-list__item {
  grid-template-columns: 1fr auto;
  padding: 0;
}

.batch-list__item--current {
  box-shadow: inset 3px 0 0 var(--ink);
  background: var(--surface-2);
}

.batch-list__pick {
  display: grid;
  grid-template-columns: 44px 1fr;
  grid-template-rows: auto auto;
  column-gap: var(--space-3);
  align-items: center;
  min-width: 0;
  padding: var(--space-2) 0 var(--space-2) var(--space-3);
  border: 0;
  background: transparent;
  text-align: left;
  color: inherit;
  cursor: pointer;
}

.batch-list__pick:hover {
  background: color-mix(in srgb, var(--surface-2) 70%, transparent);
}

.batch-list__pick:focus-visible {
  outline: none;
  box-shadow: inset var(--ring);
}

.batch-list__thumb {
  grid-row: 1 / span 2;
  width: 44px;
  height: 32px;
  object-fit: cover;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
}

.batch-list__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.batch-list__item .btn {
  margin-right: var(--space-2);
}
</style>
