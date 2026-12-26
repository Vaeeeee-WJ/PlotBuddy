import { describe, it, expect } from 'vitest'
import { buildFigureModel } from './figure'

const IMG = { width: 1000, height: 500 }
const R = (x, y, w, h) => ({ x, y, w, h })
const colorOf = (i) => ['#E53935', '#1E88E5', '#43A047', '#FB8C00'][i]
const PARAMS = { lineWidth: 2, direction: 'down', gap: 24, stripGap: 0, labels: false, labelStyle: 'numeric', labelColor: '#000000' }
const close = (a, b, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(eps)

describe('buildFigureModel', () => {
  it('is the image plus a line-width margin on every side', () => {
    const m = buildFigureModel({ image: IMG, regions: [], params: PARAMS, colorOf })
    expect(m.width).toBe(1004)
    expect(m.height).toBe(504)
    expect(m.main).toEqual({ x: 2, y: 2, w: 1000, h: 500 })
    expect(m.insets).toHaveLength(0)
    expect(m.labels).toHaveLength(0)
  })

  it('places region boxes on the original image in region colors', () => {
    const m = buildFigureModel({ image: IMG, regions: [R(0.1, 0.2, 0.3, 0.4)], params: PARAMS, colorOf })
    expect(m.regionBoxes).toEqual([{ index: 0, color: '#E53935', x: 102, y: 102, w: 300, h: 200 }])
  })

  it('positions each inset and its inner image so the region lands on the box origin', () => {
    const regions = [R(0.1, 0.1, 0.2, 0.2), R(0.5, 0.5, 0.1, 0.4)]
    const m = buildFigureModel({ image: IMG, regions, params: PARAMS, colorOf })
    expect(m.insets).toHaveLength(2)
    // 子图条紧贴原图下方（stripGap 0），与原图等宽 1000，首尾对齐
    const first = m.insets[0]
    const last = m.insets[1]
    expect(first.x).toBe(2)
    expect(first.y).toBe(502)
    close(last.x + last.w, 1002)
    expect(first.h).toBe(last.h)
    // 内部整图：区域左上角恰好落在子图盒子左上角
    for (const ins of m.insets) {
      const r = regions[ins.index]
      close(ins.imgX + r.x * ins.imgW, ins.x)
      close(ins.imgY + r.y * ins.imgH, ins.y)
      close(ins.imgW, 1000 * ins.zoom)
      close(ins.h, r.h * 500 * ins.zoom)
    }
    expect(m.insets.map((i) => i.color)).toEqual(['#E53935', '#1E88E5'])
  })

  it('numbers the original first, then the insets in strip order', () => {
    const regions = [R(0.1, 0.1, 0.2, 0.2), R(0.5, 0.5, 0.1, 0.4)]
    const m = buildFigureModel({ image: IMG, regions, params: { ...PARAMS, labels: true }, colorOf })
    expect(m.labels.map((l) => l.text)).toEqual(['(1)', '(2)', '(3)'])
    // 每个标注都在对应图像的左上角内侧
    const pad = m.fontSize * 0.45
    expect(m.labels[0].x).toBeCloseTo(m.main.x + pad)
    expect(m.labels[0].y).toBeCloseTo(m.main.y + pad + m.fontSize * 0.82)
    m.insets.forEach((ins, i) => {
      expect(m.labels[i + 1].x).toBeCloseTo(ins.x + pad)
      expect(m.labels[i + 1].y).toBeCloseTo(ins.y + pad + m.fontSize * 0.82)
    })
  })

  it('follows the selected label style and color', () => {
    const regions = [R(0.1, 0.1, 0.2, 0.2)]
    const m = buildFigureModel({
      image: IMG,
      regions,
      params: { ...PARAMS, labels: true, labelStyle: 'roman', labelColor: '#1E88E5' },
      colorOf,
    })
    expect(m.labels.map((l) => l.text)).toEqual(['(I)', '(II)'])
    expect(m.labelColor).toBe('#1E88E5')
  })

  it('scales every quantity by unit, so preview and export stay proportional', () => {
    const regions = [R(0.1, 0.1, 0.2, 0.2), R(0.5, 0.5, 0.1, 0.4)]
    const params = { ...PARAMS, labels: true }
    const full = buildFigureModel({ image: IMG, regions, params, colorOf, unit: 1 })
    const half = buildFigureModel({ image: IMG, regions, params, colorOf, unit: 0.5 })
    expect(half.width).toBeCloseTo(full.width / 2)
    expect(half.height).toBeCloseTo(full.height / 2)
    expect(half.lineWidth).toBe(full.lineWidth / 2)
    expect(half.fontSize).toBe(full.fontSize / 2)
    half.insets.forEach((ins, i) => {
      const f = full.insets[i]
      ;['x', 'y', 'w', 'h', 'imgX', 'imgY', 'imgW', 'imgH'].forEach((k) => expect(ins[k]).toBeCloseTo(f[k] / 2))
      expect(ins.zoom).toBeCloseTo(f.zoom) // 倍率是输出像素之比，不随 unit 变化
    })
  })
})
