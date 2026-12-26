<script setup>
/**
 * 效果预览：原图（带区域框）+ 拼接在一侧的放大子图 + 可选的编号标注，全部 DOM/CSS/SVG，不使用 Canvas。
 *
 * 几何与样式全部来自 buildFigureModel()（与导出共用），这里只负责把模型按 scale 换算成 CSS 像素。
 * 子图实现：固定尺寸的 <div overflow:hidden> 内放同一张 <img>，用 width/height = 原图显示尺寸 × zoom，
 * 再用 transform: translate 把框选区域推到容器左上角。
 * 标注用一层覆盖整个构图的 <svg><text>，与导出的 SVG 文本节点一一对应。
 */
import { computed } from 'vue'
import { buildFigureModel } from '../lib/figure'
import { LABEL_FONT } from '../lib/labels'

const props = defineProps({
  image: { type: Object, required: true },
  regions: { type: Array, required: true },
  params: { type: Object, required: true },
  colorOf: { type: Function, required: true },
  /** 构图区域可用的 CSS 宽度，用于计算显示比例 */
  availWidth: { type: Number, default: 800 },
})

/**
 * 原图显示宽度 = min(可用宽度, 原图宽度)（不放大原图）。
 * 下/上排列时子图条与原图等宽，所以构图宽度固定，间距变化直接体现在子图大小上。
 */
const model = computed(() => {
  const W = props.image.width
  const unit = Math.min(1, Math.max(1, props.availWidth - 4) / W)
  return buildFigureModel({ image: props.image, regions: props.regions, params: props.params, colorOf: props.colorOf, unit })
})

/** 构图超出可用宽度（左/右排列）时整体等比缩小 */
const scale = computed(() => Math.min(1, props.availWidth / model.value.width))

const s = computed(() => scale.value)
const lineWidth = computed(() => Math.max(1, model.value.lineWidth * s.value))

const px = (v) => `${v * s.value}px`

const mainStyle = computed(() => {
  const m = model.value.main
  return { left: px(m.x), top: px(m.y), width: px(m.w), height: px(m.h) }
})

/** 原图上也要画一遍区域框（预览里不再交互） */
const regionStyles = computed(() =>
  model.value.regionBoxes.map((b) => ({
    left: px(b.x),
    top: px(b.y),
    width: px(b.w),
    height: px(b.h),
    '--c': b.color,
    '--lw': `${lineWidth.value}px`,
  })),
)

/** 每个子图在屏幕上的位置与尺寸（CSS px） */
const insetStyles = computed(() =>
  model.value.insets.map((ins) => ({
    index: ins.index,
    outer: {
      left: px(ins.x),
      top: px(ins.y),
      width: px(ins.w),
      height: px(ins.h),
      '--c': ins.color,
      '--lw': `${lineWidth.value}px`,
    },
    // 内部 img 相对子图盒子的偏移与尺寸
    inner: {
      left: px(ins.imgX - ins.x),
      top: px(ins.imgY - ins.y),
      width: px(ins.imgW),
      height: px(ins.imgH),
    },
  })),
)

const frameStyle = computed(() => ({ width: px(model.value.width), height: px(model.value.height) }))

/** 标注层：<svg> 的 viewBox 就是模型坐标系，位置与字号都直接用模型单位，由 viewBox 统一缩放 */
const labelsSvgStyle = computed(() => frameStyle.value)
const labelsViewBox = computed(() => `0 0 ${model.value.width} ${model.value.height}`)
const labelAttrs = computed(() => ({
  'font-family': LABEL_FONT,
  'font-size': `${model.value.fontSize}px`,
  fill: model.value.labelColor,
  stroke: '#ffffff',
  'stroke-width': `${model.value.fontSize * 0.18}px`,
  'stroke-linejoin': 'round',
  'paint-order': 'stroke',
}))
const labelItems = computed(() => model.value.labels)
</script>

<template>
  <div class="preview" :style="frameStyle">
    <!-- 原图 -->
    <img class="preview__img" :src="image.url" :style="mainStyle" draggable="false" alt="" />

    <!-- 原图上的区域框（预览态） -->
    <div v-for="(st, i) in regionStyles" :key="'r' + i" class="preview__region" :style="st" />

    <!-- 放大子图 -->
    <div v-for="ins in insetStyles" :key="'i' + ins.index" class="preview__inset" :style="ins.outer">
      <img class="preview__inset-img" :src="image.url" :style="ins.inner" draggable="false" alt="" />
    </div>

    <!-- 编号标注 -->
    <svg v-if="labelItems.length" class="preview__labels" :style="labelsSvgStyle" :viewBox="labelsViewBox" aria-hidden="true">
      <text v-for="l in labelItems" :key="l.k" :x="l.x" :y="l.y" v-bind="labelAttrs">{{ l.text }}</text>
    </svg>
  </div>
</template>

<style scoped>
.preview {
  position: relative;
  user-select: none;
  background: var(--surface);
  box-shadow: 0 0 0 1px var(--line);
  border-radius: var(--radius);
  flex-shrink: 0;
}

.preview__img,
.preview__inset-img {
  position: absolute;
  display: block;
  max-width: none; /* 覆盖全局 max-width:100% —— 这里由 style 精确控制尺寸 */
  pointer-events: none;
  image-rendering: auto; /* 高质量重采样：缩小原图时不产生锯齿 */
}

.preview__region {
  position: absolute;
  box-sizing: border-box;
  border: var(--lw) solid var(--c);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.5);
  pointer-events: none;
}

.preview__inset {
  position: absolute;
  overflow: hidden;
  /* 用 outline 而不是 border：outline 不占布局，不会把内部裁剪区挤偏 */
  outline: var(--lw) solid var(--c);
  outline-offset: 0;
  background: var(--surface);
}

.preview__labels {
  position: absolute;
  left: 0;
  top: 0;
  pointer-events: none;
  overflow: visible;
}
</style>
