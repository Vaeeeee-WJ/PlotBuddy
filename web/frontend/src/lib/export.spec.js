import { describe, it, expect } from 'vitest'
import { figureToSvg, resolveExportScale, exportFilename, formatTimestamp, MAX_PIXELS } from './export'

const IMG = { width: 1000, height: 500 }
const R = (x, y, w, h) => ({ x, y, w, h })
const DATA_URL = 'data:image/png;base64,iVBORw0KGgo='
const colorOf = (i) => ['#E53935', '#1E88E5', '#43A047', '#FB8C00'][i]
const PARAMS = { lineWidth: 2, direction: 'down', gap: 24, stripGap: 0, labels: false, labelStyle: 'numeric', labelColor: '#000000' }

describe('exportFilename', () => {
  it('follows plotbuddy-{x}-{timestamp}.png', () => {
    expect(exportFilename(1, '20251225-143012')).toBe('plotbuddy-1-20251225-143012.png')
    expect(exportFilename(3, '20251225-143012')).toBe('plotbuddy-3-20251225-143012.png')
  })
})

describe('formatTimestamp', () => {
  it('zero-pads every field', () => {
    expect(formatTimestamp(new Date(2025, 0, 5, 7, 8, 9))).toBe('20250105-070809')
  })
})

describe('figureToSvg', () => {
  const image = { ...IMG, dataUrl: DATA_URL }

  it('emits a self-contained SVG 1.1 document sized to the model', () => {
    const out = figureToSvg({ image, regions: [R(0.1, 0.1, 0.2, 0.2)], params: PARAMS, colorOf })
    expect(out.width).toBe(1004)
    expect(out.height).toBe(1004) // 原图 500 高 + 子图 500 高 + 上下边距各 2
    // 只用 SVG 1.1 的通用子集：根元素声明 xmlns:xlink
    expect(out.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1"')).toBe(true)
    expect(out.svg).toContain(`width="1004" height="1004"`)
    expect(out.svg.trim().endsWith('</svg>')).toBe(true)
  })

  it('embeds the image as a data URL once for the original and once per inset, via xlink:href', () => {
    const out = figureToSvg({ image, regions: [R(0.1, 0.1, 0.2, 0.2), R(0.5, 0.5, 0.1, 0.4)], params: PARAMS, colorOf })
    expect(out.svg.match(/<image xlink:href="/g)).toHaveLength(3)
    expect(out.svg).not.toMatch(/<image href=/)
    expect(out.svg.match(/<clipPath /g)).toHaveLength(2)
    expect(out.svg).toContain(`xlink:href="${DATA_URL}"`)
    // 子图外框使用区域颜色
    expect(out.svg).toContain('stroke="#E53935"')
    expect(out.svg).toContain('stroke="#1E88E5"')
  })

  it('draws the original without frames when lineWidth is 0', () => {
    const out = figureToSvg({ image, regions: [R(0.1, 0.1, 0.2, 0.2)], params: { ...PARAMS, lineWidth: 0 }, colorOf })
    expect(out.svg).not.toContain('stroke=')
    expect(out.width).toBe(1000) // 无边距
  })

  it('adds label text nodes only when labels are on, with the fixed font', () => {
    const regions = [R(0.1, 0.1, 0.2, 0.2)]
    const off = figureToSvg({ image, regions, params: PARAMS, colorOf })
    expect(off.svg).not.toContain('<text')

    const on = figureToSvg({
      image,
      regions,
      params: { ...PARAMS, labels: true, labelStyle: 'alpha', labelColor: '#1E88E5' },
      colorOf,
    })
    // 每个标注两层：先白色衬边（只描边），再文字（只填充）
    const texts = on.svg.match(/<text [^>]*>\([ab]\)<\/text>/g)
    expect(texts).toHaveLength(4)
    expect(texts[0]).toContain('font-family="\'Times New Roman\', Times, serif"')
    expect(texts[0]).toContain('fill="none" stroke="#ffffff"')
    expect(texts[1]).toContain('fill="#1E88E5" stroke="none"')
    expect(texts[2]).toContain('fill="none" stroke="#ffffff"')
    expect(texts[3]).toContain('fill="#1E88E5" stroke="none"')
    expect(on.svg).not.toContain('paint-order') // 不依赖 SVG 2 的 paint-order
    // 衬边与文字位置一致
    const pos = (t) => t.match(/x="([^"]+)" y="([^"]+)"/).slice(1).join(',')
    expect(pos(texts[0])).toBe(pos(texts[1]))
  })

  it('escapes markup in label text and colors', () => {
    const on = figureToSvg({
      image,
      regions: [R(0.1, 0.1, 0.2, 0.2)],
      params: { ...PARAMS, labels: true, labelColor: '"x>&<"' },
      colorOf: () => 'red" onload="x',
    })
    expect(on.svg).not.toContain('onload="x"')
    expect(on.svg).toContain('fill="&quot;x&gt;&amp;&lt;&quot;"')
    expect(on.svg).toContain('stroke="red&quot; onload=&quot;x"')
  })
})

describe('resolveExportScale', () => {
  it('keeps the requested scale when the output is small enough', () => {
    expect(resolveExportScale({ image: IMG, regions: [], params: PARAMS }, 3)).toBe(3)
  })

  it('lowers the scale so the raster stays under the pixel cap', () => {
    const big = { width: 8000, height: 6000 }
    const unit = resolveExportScale({ image: big, regions: [], params: PARAMS }, 3)
    expect(unit).toBeLessThan(3)
    expect(8000 * unit * 6000 * unit).toBeLessThanOrEqual(MAX_PIXELS)
  })
})
