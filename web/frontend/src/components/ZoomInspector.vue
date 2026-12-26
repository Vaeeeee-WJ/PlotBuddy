<script setup>
/**
 * 局部放大：把当前操作的区域放大到与原图同宽，放在原图下方，供用户检查框选是否准确。
 * 只显示一个区域：正在绘制的草稿 > 当前激活的区域 > 最后一个区域。
 * 同样是 <div overflow:hidden> + 平移的 <img>，不使用 Canvas。
 */
import { computed } from 'vue'
import { computeInspector } from '../lib/layout'

const props = defineProps({
  image: { type: Object, required: true },
  /** 要放大的区域（归一化坐标） */
  rect: { type: Object, default: null },
  /** 区域序号（从 0 开始），用于标注 */
  index: { type: Number, default: -1 },
  color: { type: String, default: '#E53935' },
  lineWidth: { type: Number, default: 2 },
  /** 原图在舞台上的显示宽度，检视器与之同宽 */
  displayWidth: { type: Number, default: 0 },
  maxHeight: { type: Number, default: 200 },
})

// 检视器区域高度固定（见样式 .inspector），这样它出现/消失时原图不会在舞台上跳动
const MAX_HEIGHT = 200

const view = computed(() => {
  const w = props.displayWidth
  if (!props.rect || w < 40) return null
  return computeInspector(props.rect, props.image, w, Math.min(props.maxHeight, MAX_HEIGHT))
})

/** 相对原图显示尺寸的放大倍率（用户感知的倍数） */
const magnification = computed(() => {
  const v = view.value
  if (!v) return 0
  return v.zoom / props.displayWidth * props.image.width
})

const boxStyle = computed(() => {
  const v = view.value
  if (!v) return {}
  return {
    width: `${v.width}px`,
    height: `${v.height}px`,
    '--c': props.color,
    '--lw': `${props.lineWidth}px`,
  }
})

const imgStyle = computed(() => {
  const v = view.value
  if (!v) return {}
  return {
    width: `${props.image.width * v.zoom}px`,
    height: `${props.image.height * v.zoom}px`,
    transform: `translate(${-v.tx}px, ${-v.ty}px)`,
  }
})
</script>

<template>
  <div v-if="view" class="inspector" aria-label="局部放大">
    <div class="inspector__head">
      <span class="inspector__dot" :style="{ background: color }" />
      <span class="inspector__title">局部放大</span>
      <span class="inspector__meta">
        <template v-if="index >= 0">区域 {{ index + 1 }} · </template>{{ magnification.toFixed(1) }}×
      </span>
    </div>
    <div class="inspector__box" :style="boxStyle">
      <img class="inspector__img" :src="image.url" :style="imgStyle" draggable="false" alt="" />
    </div>
  </div>
  <div v-else class="inspector inspector--empty">
    <div class="inspector__head">
      <span class="inspector__title">局部放大</span>
    </div>
    <p class="inspector__hint">框选或点选一个区域后，这里显示它的放大图</p>
  </div>
</template>

<style scoped>
/* 高度固定 = 上内边距 12 + 标题行 20 + 间距 8 + 放大框上限 200 + 下内边距 16 */
.inspector {
  flex-shrink: 0;
  box-sizing: border-box;
  height: 256px;
  padding: var(--space-3) var(--space-5) var(--space-4);
  border-top: 1px solid var(--line);
  background: var(--surface-2);
  overflow: hidden;
}

@media (max-width: 900px) {
  .inspector {
    display: none; /* 单列布局下舞台高度有限，不预留检视器 */
  }
}

.inspector__head {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-bottom: var(--space-2);
  font-size: var(--fs-xs);
  color: var(--ink-2);
}

.inspector__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.inspector__title {
  font-weight: 600;
}

.inspector__meta {
  color: var(--ink-3);
  font-variant-numeric: tabular-nums;
}

.inspector__box {
  position: relative;
  overflow: hidden;
  outline: var(--lw) solid var(--c);
  outline-offset: 0;
  background: var(--surface);
}

.inspector__img {
  position: absolute;
  left: 0;
  top: 0;
  display: block;
  max-width: none;
  pointer-events: none;
}

.inspector--empty .inspector__head {
  margin-bottom: var(--space-1);
}

.inspector__hint {
  font-size: var(--fs-sm);
  color: var(--ink-3);
}
</style>
