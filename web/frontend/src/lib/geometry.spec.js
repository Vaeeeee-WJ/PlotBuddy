import { describe, it, expect } from 'vitest'
import {
  normalizeRect,
  isRectUsable,
  toNormalized,
  toPixels,
  moveRect,
  resizeRect,
  clamp,
  clamp01,
} from './geometry'

describe('normalizeRect', () => {
  it('produces positive width/height regardless of drag direction', () => {
    const a = normalizeRect({ x: 0.8, y: 0.7 }, { x: 0.2, y: 0.1 })
    expect(a).toEqual({ x: 0.2, y: 0.1, w: 0.6, h: 0.6 })
    const b = normalizeRect({ x: 0.2, y: 0.1 }, { x: 0.8, y: 0.7 })
    expect(b).toEqual(a)
  })

  it('clamps to [0, 1]', () => {
    const r = normalizeRect({ x: -0.3, y: 1.4 }, { x: 0.5, y: 0.2 })
    expect(r).toEqual({ x: 0, y: 0.2, w: 0.5, h: 0.8 })
  })
})

describe('isRectUsable', () => {
  it('rejects accidental clicks', () => {
    expect(isRectUsable({ x: 0.1, y: 0.1, w: 0.002, h: 0.3 })).toBe(false)
    expect(isRectUsable({ x: 0.1, y: 0.1, w: 0.2, h: 0.004 })).toBe(false)
    expect(isRectUsable({ x: 0.1, y: 0.1, w: 0.2, h: 0.3 })).toBe(true)
  })
})

describe('toNormalized / toPixels', () => {
  it('round-trips through display pixels', () => {
    const n = toNormalized(120, 60, 400, 300)
    expect(n).toEqual({ x: 0.3, y: 0.2 })
    const px = toPixels({ x: 0.3, y: 0.2, w: 0.4, h: 0.5 }, 400, 300)
    expect(px).toEqual({ left: 120, top: 60, width: 160, height: 150 })
  })

  it('clamps points outside the image', () => {
    expect(toNormalized(-10, 999, 100, 100)).toEqual({ x: 0, y: 1 })
  })
})

describe('moveRect / resizeRect', () => {
  const base = { x: 0.2, y: 0.2, w: 0.3, h: 0.3 }

  it('moves but stays inside the image', () => {
    expect(moveRect(base, 1, -1)).toEqual({ x: 0.7, y: 0, w: 0.3, h: 0.3 })
  })

  it('resizes from the south-east corner', () => {
    expect(resizeRect(base, 'se', 0.1, -0.1)).toEqual({ x: 0.2, y: 0.2, w: 0.4, h: 0.2 })
  })

  it('resizes from the north-west corner, moving the origin', () => {
    expect(resizeRect(base, 'nw', 0.1, 0.1)).toEqual({ x: 0.3, y: 0.3, w: 0.2, h: 0.2 })
  })

  it('never lets a resize collapse the rect below the minimum', () => {
    const r = resizeRect(base, 'se', -1, -1)
    expect(r.w).toBeGreaterThanOrEqual(0.01)
    expect(r.h).toBeGreaterThanOrEqual(0.01)
  })

  it('never lets a resize push past the image edge', () => {
    const r = resizeRect(base, 'se', 5, 5)
    expect(r.x + r.w).toBeLessThanOrEqual(1)
    expect(r.y + r.h).toBeLessThanOrEqual(1)
  })
})

describe('clamp helpers', () => {
  it('clamps values', () => {
    expect(clamp(5, 0, 3)).toBe(3)
    expect(clamp(-1, 0, 3)).toBe(0)
    expect(clamp01(1.5)).toBe(1)
  })
})
