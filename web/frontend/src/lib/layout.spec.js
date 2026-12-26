import { describe, it, expect } from 'vitest'
import { computeStripLayout, composeFigure, computeInspector } from './layout'

const IMG = { width: 1000, height: 500 }
const R = (x, y, w, h) => ({ x, y, w, h })
const close = (a, b, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(eps)

describe('computeStripLayout', () => {
  it('returns empty for no regions', () => {
    const l = computeStripLayout([], IMG, { direction: 'down', gap: 20 })
    expect(l.items).toHaveLength(0)
    expect(l.stripLength).toBe(0)
  })

  it('stretches a single region to the full image width (down)', () => {
    // 区域 200×100 px（宽高比 2）→ 子图 1000×500
    const l = computeStripLayout([R(0.1, 0.2, 0.2, 0.2)], IMG, { direction: 'down', gap: 20 })
    expect(l.items[0]).toMatchObject({ offset: 0, length: 1000, cross: 500, w: 1000, h: 500 })
    expect(l.horizontal).toBe(true)
    expect(l.stripLength).toBe(1000)
    expect(l.crossSize).toBe(500)
    close(l.items[0].zoom, 5) // 1000 / 200
  })

  it('gives all insets the same height and spans the image width with gaps (down)', () => {
    const regions = [R(0.1, 0.1, 0.2, 0.2), R(0.5, 0.5, 0.1, 0.4)] // 200×100 (比 2), 100×200 (比 0.5)
    const l = computeStripLayout(regions, IMG, { direction: 'down', gap: 100 })
    // 1000 - 100 = 900；高 = 900 / (2 + 0.5) = 360 → 宽 720 / 180
    expect(l.items[0]).toMatchObject({ offset: 0, length: 720, cross: 360 })
    expect(l.items[1]).toMatchObject({ offset: 820, length: 180, cross: 360 })
    expect(l.stripLength).toBe(1000) // 与原图等宽，首尾对齐
    // 每个子图的 zoom 都满足 h = r.h × H × zoom
    close(l.items[0].h, regions[0].h * IMG.height * l.items[0].zoom)
    close(l.items[1].h, regions[1].h * IMG.height * l.items[1].zoom)
  })

  it('a larger gap lowers the magnification', () => {
    const regions = [R(0.1, 0.1, 0.2, 0.2), R(0.5, 0.5, 0.1, 0.4)]
    const small = computeStripLayout(regions, IMG, { direction: 'down', gap: 10 })
    const large = computeStripLayout(regions, IMG, { direction: 'down', gap: 200 })
    expect(large.items[0].zoom).toBeLessThan(small.items[0].zoom)
    expect(small.stripLength).toBe(1000)
    expect(large.stripLength).toBe(1000)
  })

  it('gives all insets the same width and spans the image height (right)', () => {
    const regions = [R(0.1, 0.1, 0.2, 0.2), R(0.5, 0.5, 0.1, 0.4)] // 比例 2, 0.5
    const l = computeStripLayout(regions, IMG, { direction: 'right', gap: 100 })
    expect(l.horizontal).toBe(false)
    // 500 - 100 = 400；宽 = 400 / (1/2 + 1/0.5) = 160 → 比例 2 高 80，比例 0.5 高 320
    expect(l.items[0]).toMatchObject({ offset: 0, length: 80, cross: 160, w: 160, h: 80 })
    expect(l.items[1]).toMatchObject({ offset: 180, length: 320, cross: 160, w: 160, h: 320 })
    expect(l.stripLength).toBe(500)
  })

  it('ignores gap when there is only one region', () => {
    const l = computeStripLayout([R(0.1, 0.1, 0.2, 0.2)], IMG, { direction: 'up', gap: 80 })
    expect(l.stripLength).toBe(1000)
  })

  it('accepts a display unit so the same rules apply at preview size', () => {
    const l = computeStripLayout([R(0.1, 0.1, 0.2, 0.2)], IMG, { direction: 'down', gap: 0 }, 0.5)
    expect(l.stripLength).toBe(500)
    expect(l.items[0]).toMatchObject({ w: 500, h: 250 })
  })
})

describe('composeFigure', () => {
  const regions = [R(0.1, 0.1, 0.2, 0.2)]

  it('places the strip below the image, aligned to its left edge (down)', () => {
    const f = composeFigure(regions, IMG, { direction: 'down', gap: 0 }, 1, 40)
    expect(f).toMatchObject({ imgX: 0, imgY: 0, stripX: 0, stripY: 540, width: 1000, height: 1040 })
  })

  it('places the strip above the image (up)', () => {
    const f = composeFigure(regions, IMG, { direction: 'up', gap: 0 }, 1, 40)
    expect(f).toMatchObject({ imgX: 0, imgY: 540, stripX: 0, stripY: 0, width: 1000, height: 1040 })
  })

  it('places the strip to the right, aligned to the top edge (right)', () => {
    const f = composeFigure(regions, IMG, { direction: 'right', gap: 0 }, 1, 40)
    // 区域 2:1 等宽撑满 500 高 → 子图 1000×500
    expect(f).toMatchObject({ imgX: 0, imgY: 0, stripX: 1040, stripY: 0, width: 2040, height: 500 })
  })

  it('places the strip to the left (left)', () => {
    const f = composeFigure(regions, IMG, { direction: 'left', gap: 0 }, 1, 40)
    expect(f).toMatchObject({ imgX: 1040, imgY: 0, stripX: 0, stripY: 0, width: 2040, height: 500 })
  })

  it('is just the image when there are no regions', () => {
    const f = composeFigure([], IMG, { direction: 'down', gap: 0 }, 1, 40)
    expect(f).toMatchObject({ width: 1000, height: 500 })
    expect(f.layout.items).toHaveLength(0)
  })
})

describe('computeInspector', () => {
  it('magnifies the region to the target width', () => {
    const v = computeInspector(R(0.1, 0.2, 0.25, 0.5), IMG, 800)
    expect(v.width).toBe(800)
    expect(v.height).toBe(800) // 区域 250×250
    close(v.zoom, 800 / 250)
    close(v.tx, 0.1 * 1000 * v.zoom)
    close(v.ty, 0.2 * 500 * v.zoom)
  })

  it('caps the height for tall regions, which lowers the zoom', () => {
    const v = computeInspector(R(0.1, 0, 0.1, 1), IMG, 800, 240) // 区域 100×500
    expect(v.height).toBe(240)
    expect(v.width).toBe(48)
    close(v.zoom, 240 / 500)
  })

  it('returns null without a usable rect', () => {
    expect(computeInspector(null, IMG, 800)).toBeNull()
    expect(computeInspector(R(0, 0, 0, 0.2), IMG, 800)).toBeNull()
  })
})
