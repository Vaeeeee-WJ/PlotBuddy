/**
 * 区域几何：所有区域以「相对原图的归一化坐标」存储（x, y, w, h ∈ [0, 1]）。
 * 好处：与显示尺寸解耦 —— 窗口缩放、图片缩放都不影响区域；
 * 预设模板也能把同一组比例套用到任意尺寸的新图上。
 */

export const REGION_COLORS = ['#E53935', '#1E88E5', '#43A047', '#FB8C00']
export const REGION_NAMES = ['红', '蓝', '绿', '橙']
export const MIN_REGION_SIZE = 0.01 // 归一化最小边长，小于此值视为误点

export const DEFAULT_PARAMS = Object.freeze({
  regionCount: 1,
  lineWidth: 2,
  direction: 'down', // down | up | left | right
  gap: 24, // 子图之间的间距（原图像素）；放大倍率由间距与区域形状自动决定
  stripGap: 0, // 子图条与原图之间的间距（原图像素）
  // 预览 / 导出图上的编号标注（可选，默认关闭）
  labels: false,
  labelStyle: 'numeric', // numeric (1) | alpha (a) | roman (I)
  labelColor: '#000000',
  livePreview: true,
  colors: [...REGION_COLORS],
})

/**
 * 把鼠标起止点（归一化）规整为规范的矩形。
 * 任意方向拖拽都会得到正宽高的区域，并裁剪到 [0,1]。
 */
export function normalizeRect(a, b) {
  const x0 = clamp01(Math.min(a.x, b.x))
  const y0 = clamp01(Math.min(a.y, b.y))
  const x1 = clamp01(Math.max(a.x, b.x))
  const y1 = clamp01(Math.max(a.y, b.y))
  return roundRect({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 })
}

export function isRectUsable(rect) {
  return rect.w >= MIN_REGION_SIZE && rect.h >= MIN_REGION_SIZE
}

export function clamp01(v) {
  return Math.min(1, Math.max(0, v))
}

export function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v))
}

/** 把浮点结果整理到 1e-6 精度，避免 0.1+0.2 这类误差进入区域数据 */
function roundRect(r) {
  const f = (v) => Math.round(v * 1e6) / 1e6
  return { x: f(r.x), y: f(r.y), w: f(r.w), h: f(r.h) }
}

/**
 * 把容器内的像素坐标换算成归一化坐标。
 * 超出图片边界的点会被裁到边界，这样从图片外侧拖入也能得到合法区域。
 */
export function toNormalized(px, py, rectWidth, rectHeight) {
  return {
    x: clamp01(px / rectWidth),
    y: clamp01(py / rectHeight),
  }
}

/**
 * 把归一化区域换算回显示像素，用于渲染叠加层的 style。
 * 归一化坐标乘以显示尺寸后取整到物理像素，避免 1px 边框出现半像素模糊。
 */
export function toPixels(rect, rectWidth, rectHeight) {
  return {
    left: Math.round(rect.x * rectWidth),
    top: Math.round(rect.y * rectHeight),
    width: Math.max(1, Math.round(rect.w * rectWidth)),
    height: Math.max(1, Math.round(rect.h * rectHeight)),
  }
}

/** 移动区域（归一化），保持尺寸，限制在图片范围内。 */
export function moveRect(rect, dx, dy) {
  return roundRect({
    w: rect.w,
    h: rect.h,
    x: clamp(rect.x + dx, 0, 1 - rect.w),
    y: clamp(rect.y + dy, 0, 1 - rect.h),
  })
}

/** 调整区域大小。handle 形如 'se' / 'nw' / 'n' 等。 */
export function resizeRect(rect, handle, dx, dy) {
  let { x, y, w, h } = rect
  const min = MIN_REGION_SIZE

  if (handle.includes('e')) w = clamp(w + dx, min, 1 - x)
  if (handle.includes('s')) h = clamp(h + dy, min, 1 - y)
  if (handle.includes('w')) {
    const newX = clamp(x + dx, 0, x + w - min)
    w = w + (x - newX)
    x = newX
  }
  if (handle.includes('n')) {
    const newY = clamp(y + dy, 0, y + h - min)
    h = h + (y - newY)
    y = newY
  }
  return roundRect({ x, y, w, h })
}

/**
 * 在缩放/拖动结束后确保区域仍有效（宽高 ≥ 最小值）。
 * 极端情况下（图片很小或 handle 操作过度）由调用方丢弃该次操作。
 */
export function sanitizeRect(rect) {
  return {
    x: clamp01(rect.x),
    y: clamp01(rect.y),
    w: clamp(rect.w, 0, 1 - clamp01(rect.x)),
    h: clamp(rect.h, 0, 1 - clamp01(rect.y)),
  }
}
