/**
 * 效果图的统一模型：预览（DOM）与导出（SVG）都从这里取几何和样式，
 * 因此排列方向、间距、线宽、倍率、颜色、标注在两边天然一致。
 *
 * 坐标单位 = 输出像素；unit = 原图 1 像素对应的输出像素数。
 * 线宽、间距等参数以原图像素为单位，内部乘以 unit。
 */
import { composeFigure } from './layout'
import { labelText, labelFontSize } from './labels'

/**
 * @param {{ image: {width,height}, regions: Array, params: Object, colorOf: Function, unit: number }} spec
 *   params: { lineWidth, gap, stripGap, direction, labels, labelStyle, labelColor, ... }
 */
export function buildFigureModel({ image, regions, params, colorOf, unit = 1 }) {
  const lineWidth = Math.max(0, params.lineWidth || 0) * unit
  const fig = composeFigure(regions, image, params, unit, params.stripGap)
  // 子图外框画在盒子外侧（与 DOM 的 outline 一致），四周至少留一个线宽，避免被裁掉
  const margin = lineWidth
  const width = fig.width + margin * 2
  const height = fig.height + margin * 2

  const main = { x: margin + fig.imgX, y: margin + fig.imgY, w: fig.imgW, h: fig.imgH }

  // 原图上的区域框（边框画在框内，与 DOM border-box 一致）
  const regionBoxes = regions.map((r, i) => ({
    index: i,
    color: colorOf(i),
    x: main.x + r.x * fig.imgW,
    y: main.y + r.y * fig.imgH,
    w: r.w * fig.imgW,
    h: r.h * fig.imgH,
  }))

  const insets = fig.layout.items.map((item) => {
    const r = regions[item.index]
    const x = margin + (fig.layout.horizontal ? fig.stripX + item.offset : fig.stripX)
    const y = margin + (fig.layout.horizontal ? fig.stripY : fig.stripY + item.offset)
    const imgW = fig.imgW * item.zoom
    const imgH = fig.imgH * item.zoom
    return {
      index: item.index,
      color: colorOf(item.index),
      x,
      y,
      w: item.w,
      h: item.h,
      zoom: item.zoom,
      // 子图内部整张原图的位置：把区域左上角推到子图盒子原点
      imgX: x - r.x * imgW,
      imgY: y - r.y * imgH,
      imgW,
      imgH,
    }
  })

  // 标注：原图 (1)，子图依次 (2)(3)…
  const fontSize = labelFontSize(fig.width)
  const pad = fontSize * 0.45
  const baseline = fontSize * 0.82 // 近似 ascent，避免依赖 dominant-baseline 的渲染器差异
  const labels = []
  if (params.labels) {
    labels.push({ k: 0, text: labelText(0, params.labelStyle), x: main.x + pad, y: main.y + pad + baseline })
    for (const ins of insets) {
      labels.push({ k: ins.index + 1, text: labelText(ins.index + 1, params.labelStyle), x: ins.x + pad, y: ins.y + pad + baseline })
    }
  }

  return {
    width,
    height,
    margin,
    lineWidth,
    main,
    regionBoxes,
    insets,
    labels,
    fontSize,
    labelColor: params.labelColor || '#000000',
    fig,
  }
}
