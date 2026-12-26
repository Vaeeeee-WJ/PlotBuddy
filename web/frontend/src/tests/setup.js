import { beforeEach } from 'vitest'

// jsdom 缺少的浏览器 API：给出最小可用的替身
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    constructor(cb) {
      this.cb = cb
    }
    observe(el) {
      // 立即回调一次，模拟首次测量
      this.cb([{ contentRect: { width: 800, height: 600 } }], this)
    }
    unobserve() {}
    disconnect() {}
  }
}

beforeEach(() => {
  document.documentElement.dataset.theme = ''
})
