/**
 * 预览 / 导出布局：纯函数，便于单元测试。
 * 所有坐标都是「输出像素」；unit = 原图 1 像素对应的输出像素数
 * （预览时由组件按可用宽度算出，导出时取 1 / 2 / 3 等倍率）。
 * 间距类参数（gap、stripGap）以「原图像素」为单位，内部乘以 unit，这样预览与导出比例一致。
 *
 * 拼接规则：
 *  - 子图条与原图对齐：排在下方/上方时子图条总宽 = 原图显示宽；
 *    排在左/右时子图条总高 = 原图显示高。
 *  - 下/上排列时所有子图等高（高度按各自宽高比分配宽度）；
 *    左/右排列时所有子图等宽。因此每个子图的放大倍率由区域形状决定。
 *  - 第一个子图与原图起始边对齐，最后一个与结束边对齐，子图之间用 gap 隔开；
 *    gap 越大，留给子图的空间越少，放大倍率就越低。
 */
export function computeStripLayout(regions, imgSize, params, unit = 1) {
  const horizontal = params.direction === 'down' || params.direction === 'up'
  const W = imgSize.width * unit
  const H = imgSize.height * unit
  const n = regions.length
  if (!n) return { horizontal, stripLength: 0, crossSize: 0, items: [] }

  const gap = (n > 1 ? Math.max(0, params.gap || 0) : 0) * unit
  const usable = (horizontal ? W : H) - gap * (n - 1)
  // 宽高比（显示像素下）。横向：宽 = 高 × 比例；纵向：高 = 宽 / 比例
  const aspects = regions.map((r) => (r.w * W) / (r.h * H))
  const sumA = horizontal
    ? aspects.reduce((a, b) => a + b, 0)
    : aspects.reduce((a, b) => a + 1 / b, 0)
  const cross = usable / sumA // 横向：公共高度；纵向：公共宽度

  const items = []
  let offset = 0
  for (let i = 0; i < n; i++) {
    const length = horizontal ? cross * aspects[i] : cross / aspects[i]
    const w = horizontal ? length : cross
    const h = horizontal ? cross : length
    // 每显示像素对应原图像素数的倒数：内部 <img> 宽 = 原图宽 × zoom
    const zoom = w / (regions[i].w * W)
    items.push({ index: i, offset, length, cross, w, h, zoom })
    offset += length + gap
  }
  return { horizontal, stripLength: offset - gap, crossSize: cross, items }
}

/**
 * 整张效果图的构图：原图 + 一侧的子图条。
 * @returns {{ layout, imgX, imgY, stripX, stripY, width, height }}
 *   (imgX, imgY) 原图左上角；(stripX, stripY) 子图条左上角；width/height 构图总尺寸
 */
export function composeFigure(regions, imgSize, params, unit = 1, stripGap = 0) {
  const layout = computeStripLayout(regions, imgSize, params, unit)
  const W = imgSize.width * unit
  const H = imgSize.height * unit
  const hasStrip = layout.items.length > 0
  const dir = params.direction
  const gapPx = Math.max(0, stripGap || 0) * unit

  let imgX = 0
  let imgY = 0
  let stripX = 0
  let stripY = 0
  let width = W
  let height = H

  if (layout.horizontal) {
    stripX = 0
    height = H + (hasStrip ? gapPx + layout.crossSize : 0)
    if (dir === 'down') {
      stripY = H + gapPx
    } else {
      imgY = layout.crossSize + gapPx
      stripY = 0
    }
  } else {
    stripY = 0
    width = W + (hasStrip ? gapPx + layout.crossSize : 0)
    if (dir === 'right') {
      stripX = W + gapPx
    } else {
      imgX = layout.crossSize + gapPx
      stripX = 0
    }
  }
  return { layout, imgX, imgY, stripX, stripY, width, height, imgW: W, imgH: H }
}

/**
 * 原图区域的「局部放大」检视器：默认把区域放大到与原图同宽，
 * 高度超过 maxHeight 时改为按高度适配。
 * @returns {{ zoom, width, height, tx, ty }} zoom 为每原图像素对应的显示像素数
 */
export function computeInspector(rect, imgSize, targetWidth, maxHeight = Infinity) {
  if (!rect || rect.w <= 0 || rect.h <= 0) return null
  const W = imgSize.width
  const H = imgSize.height
  const zoom = Math.min(targetWidth / (rect.w * W), maxHeight / (rect.h * H))
  return {
    zoom,
    width: rect.w * W * zoom,
    height: rect.h * H * zoom,
    tx: rect.x * W * zoom,
    ty: rect.y * H * zoom,
  }
}
