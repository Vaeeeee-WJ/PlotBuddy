import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import PreviewCanvas from './PreviewCanvas.vue'
import { DEFAULT_PARAMS } from '../lib/geometry'

const IMG = { url: 'data:,', width: 1000, height: 500 }
const R = (x, y, w, h) => ({ x, y, w, h })
const colorOf = (i) => DEFAULT_PARAMS.colors[i]
const mountWith = (params, regions = [R(0.1, 0.1, 0.2, 0.2)]) =>
  mount(PreviewCanvas, {
    // availWidth = 构图宽 1004 → unit 恰为 1，断言里可以直接用模型坐标
    props: { image: IMG, regions, params: { ...DEFAULT_PARAMS, ...params }, colorOf, availWidth: 1004 },
  })

describe('PreviewCanvas · 标注', () => {
  it('renders no label layer while labels are off', () => {
    const w = mountWith({})
    expect(w.find('.preview__labels').exists()).toBe(false)
    w.unmount()
  })

  it('draws one <text> per image in Times New Roman with the chosen color', () => {
    const w = mountWith({ labels: true, labelStyle: 'alpha', labelColor: '#1E88E5' }, [R(0.1, 0.1, 0.2, 0.2), R(0.5, 0.5, 0.1, 0.4)])
    const texts = w.findAll('.preview__labels text')
    expect(texts.map((t) => t.text())).toEqual(['(a)', '(b)', '(c)'])
    for (const t of texts) {
      expect(t.attributes('font-family')).toContain('Times New Roman')
      expect(t.attributes('fill')).toBe('#1E88E5')
      expect(Number(t.attributes('stroke-width').replace('px', ''))).toBeGreaterThan(0)
      expect(t.attributes('paint-order')).toBe('stroke')
    }
    // 标注层覆盖整个构图，viewBox 即模型坐标（两个子图等高 390.4：976 / (2 + 0.5)）
    const svg = w.find('.preview__labels')
    expect(svg.attributes('viewBox')).toBe('0 0 1004 894.4')
    w.unmount()
  })

  it('sits inside the top-left corner of each image', () => {
    const w = mountWith({ labels: true }, [R(0.1, 0.1, 0.2, 0.2)])
    const [main, inset] = w.findAll('.preview__labels text')
    const fontSize = Number(main.attributes('font-size').replace('px', ''))
    const pad = fontSize * 0.45
    // 原图左上角在 (2, 2)，子图左上角在 (2, 502)
    expect(Number(main.attributes('x'))).toBeCloseTo(2 + pad, 1)
    expect(Number(main.attributes('y'))).toBeGreaterThan(2)
    expect(Number(main.attributes('y'))).toBeLessThan(2 + fontSize * 1.5)
    expect(Number(inset.attributes('x'))).toBeCloseTo(2 + pad, 1)
    expect(Number(inset.attributes('y'))).toBeGreaterThan(502)
    expect(Number(inset.attributes('y'))).toBeLessThan(502 + fontSize * 1.5)
    w.unmount()
  })
})
