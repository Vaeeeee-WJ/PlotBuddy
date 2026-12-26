import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ParamPanel from './ParamPanel.vue'
import { DEFAULT_PARAMS } from '../lib/geometry'

const base = (overrides = {}) => ({
  params: { ...DEFAULT_PARAMS, colors: [...DEFAULT_PARAMS.colors] },
  regions: [],
  image: { width: 1000, height: 500 },
  images: [],
  currentIndex: 0,
  hasImage: true,
  canUndo: false,
  canRedo: false,
  ...overrides,
})

describe('ParamPanel · 标注', () => {
  it('is off by default and emits update:labels when toggled', async () => {
    const w = mount(ParamPanel, { props: base() })
    const toggle = w.find('input[aria-label="编号标注"]')
    expect(toggle.element.checked).toBe(false)
    expect(w.find('[aria-label="标注样式"]').exists()).toBe(false)

    await toggle.setValue(true)
    expect(w.emitted('update:labels')).toEqual([[true]])
    w.unmount()
  })

  it('offers the three styles and the text color once enabled', async () => {
    const w = mount(ParamPanel, { props: base({ params: { ...DEFAULT_PARAMS, labels: true } }) })
    const styles = w.findAll('[aria-label="标注样式"] button')
    expect(styles.map((b) => b.text())).toEqual(['(1) (2) (3)', '(a) (b) (c)', '(I) (II) (III)'])
    expect(styles[0].attributes('aria-pressed')).toBe('true')

    await styles[1].trigger('click')
    expect(w.emitted('update:labelStyle')).toEqual([['alpha']])

    await w.find('input[aria-label="标注颜色"]').setValue('#112233')
    expect(w.emitted('update:labelColor')).toEqual([['#112233']])
    w.unmount()
  })
})

describe('ParamPanel · 导出', () => {
  it('is hidden until an image is loaded', () => {
    const w = mount(ParamPanel, { props: base({ hasImage: false }) })
    expect(w.find('[aria-label="导出分辨率"]').exists()).toBe(false)
    expect(w.text()).not.toContain('导出 PNG')
    w.unmount()
  })

  it('exports PNG only, defaults to 1× and emits the chosen scale', async () => {
    const w = mount(ParamPanel, { props: base() })
    // 不再有格式选择：只提供 PNG
    expect(w.find('[aria-label="导出格式"]').exists()).toBe(false)
    expect(w.text()).not.toContain('SVG')
    expect(w.find('[aria-label="导出分辨率"] button[aria-pressed="true"]').text()).toBe('1×')

    await w.findAll('[aria-label="导出分辨率"] button')[2].trigger('click')
    expect(w.emitted('update:exportScale')).toEqual([[3]])

    const btn = w.findAll('button').find((b) => b.text().startsWith('导出'))
    expect(btn.text()).toContain('导出 PNG')
    await btn.trigger('click')
    expect(w.emitted('export')).toHaveLength(1)
    w.unmount()
  })

  it('offers exporting the whole batch and shows export errors', async () => {
    const images = [
      { id: 1, url: 'data:,', name: 'a.png', size: 10, width: 100, height: 100 },
      { id: 2, url: 'data:,', name: 'b.png', size: 10, width: 100, height: 100 },
      { id: 3, url: 'data:,', name: 'c.png', size: 10, width: 100, height: 100 },
    ]
    const w = mount(ParamPanel, { props: base({ images, exportError: '导出失败：测试' }) })
    const all = w.findAll('button').find((b) => b.text() === '导出全部 3 张')
    expect(all.exists()).toBe(true)
    await all.trigger('click')
    expect(w.emitted('export-all')).toHaveLength(1)
    expect(w.find('[role="alert"]').text()).toBe('导出失败：测试')
    w.unmount()
  })
})
