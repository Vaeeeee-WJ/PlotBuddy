import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ZoomInspector from './ZoomInspector.vue'

const IMG = { url: 'data:,', width: 1000, height: 500 }

describe('ZoomInspector', () => {
  it('renders the region as wide as the displayed image', () => {
    const w = mount(ZoomInspector, {
      props: { image: IMG, rect: { x: 0.1, y: 0.2, w: 0.5, h: 0.2 }, index: 0, color: '#E53935', lineWidth: 2, displayWidth: 800 },
    })
    const box = w.find('.inspector__box').element
    expect(box.style.width).toBe('800px')
    expect(box.style.height).toBe('160px') // 区域 500×100 px，放大 1.6×
    expect(w.text()).toContain('区域 1')
    expect(w.text()).toContain('2.0×') // 1 / 0.5，相对原图显示尺寸
    w.unmount()
  })

  it('caps tall regions at the maximum height', () => {
    const w = mount(ZoomInspector, {
      props: { image: IMG, rect: { x: 0, y: 0, w: 0.1, h: 1 }, index: -1, color: '#E53935', lineWidth: 2, displayWidth: 800 },
    })
    const box = w.find('.inspector__box').element
    expect(box.style.height).toBe('200px')
    expect(box.style.width).toBe('40px')
    w.unmount()
  })

  it('shows a hint instead of a box when there is no region', () => {
    const w = mount(ZoomInspector, { props: { image: IMG, rect: null, displayWidth: 800 } })
    expect(w.find('.inspector__box').exists()).toBe(false)
    expect(w.text()).toContain('框选或点选一个区域')
    w.unmount()
  })
})
