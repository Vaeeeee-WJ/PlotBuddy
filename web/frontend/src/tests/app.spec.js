import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import App from '../App.vue'

describe('App', () => {
  it('mounts and shows the privacy line', () => {
    const w = mount(App, { attachTo: document.body })
    expect(document.body.textContent).toContain('本地处理')
    w.unmount()
  })
})
