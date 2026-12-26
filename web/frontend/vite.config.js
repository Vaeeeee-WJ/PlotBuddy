import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// 开发时：Vite 服务前端（5173），/api 代理到 Django（8000）。
// 生产时：`npm run build` 产物由 Django 直接托管（见 backend/urls.py）。
export default defineConfig({
  plugins: [vue()],
  // EdgeOne Makers 预览环境会注入资源前缀；本地/生产为 undefined 时 Vite 视为 '/'
  base: process.env.EDGEONE_PREVIEW_ASSET_PREFIX,
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://127.0.0.1:8000', changeOrigin: true },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/tests/setup.js'],
    include: ['src/**/*.spec.js'],
  },
})
