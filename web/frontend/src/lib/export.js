/**
 * 导出：把效果图模型序列化成自包含的 SVG，再由浏览器光栅化为 PNG。
 *
 * 约束回顾：渲染、放大、排版全部在 SVG / DOM 中完成，不使用 Canvas 绘图。
 * 唯一接触 <canvas> 的地方是 rasterizeSvg()：浏览器原生 SVG → PNG 的两行调用
 * （drawImage + toBlob），不含任何绘制逻辑。
 *
 * 对外只提供 PNG：SVG 仅作为中间产物在浏览器内光栅化，不作为文件输出
 * （常见办公软件对 SVG 支持参差，直接给用户 SVG 文件会出现丢图、丢标注的问题）。
 */
import { LABEL_FONT } from './labels'
import { buildFigureModel } from './figure'

/** 光栅化输出上限（像素总数），避免超大图把浏览器内存撑爆 */
export const MAX_PIXELS = 80_000_000

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const n = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(2))

/** 按输出倍率选一个不超过像素上限的 unit（原图像素 → 输出像素） */
export function resolveExportScale({ image, regions, params }, scale = 1) {
  const probe = buildFigureModel({ image, regions, params, colorOf: () => '#000', unit: 1 })
  const base = probe.width * probe.height
  const maxUnit = Math.sqrt(MAX_PIXELS / Math.max(1, base))
  return Math.max(0.05, Math.min(scale, maxUnit))
}

/**
 * 生成自包含 SVG 字符串，供 rasterizeSvg() 装进 <img> 光栅化。imageDataUrl 必须是 data: URL
 * （外链 / blob: 在独立文档中不会加载）。
 *
 * 按 SVG 1.1 写法输出，只依赖最通用的特性子集：<image> 用 xlink:href 并声明 xmlns:xlink，
 * 标注的白色衬边用两层 <text>（先描边、后填充）而不是 paint-order。
 */
export function figureToSvg({ image, regions, params, colorOf, scale = 1 }) {
  const unit = resolveExportScale({ image, regions, params }, scale)
  const m = buildFigureModel({ image, regions, params, colorOf, unit })
  const lw = m.lineWidth
  const parts = []

  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="${n(m.width)}" height="${n(m.height)}" viewBox="0 0 ${n(m.width)} ${n(m.height)}">`,
  )
  parts.push(`<rect width="${n(m.width)}" height="${n(m.height)}" fill="#ffffff"/>`)

  // 原图
  parts.push(
    `<image xlink:href="${image.dataUrl}" x="${n(m.main.x)}" y="${n(m.main.y)}" width="${n(m.main.w)}" height="${n(m.main.h)}" preserveAspectRatio="none"/>`,
  )

  // 原图上的区域框：描边居中，所以向内收半个线宽（= DOM 的 border-box 效果）
  for (const b of m.regionBoxes) {
    if (lw <= 0) break
    parts.push(
      `<rect x="${n(b.x + lw / 2)}" y="${n(b.y + lw / 2)}" width="${n(Math.max(0, b.w - lw))}" height="${n(Math.max(0, b.h - lw))}" fill="none" stroke="${esc(b.color)}" stroke-width="${n(lw)}"/>`,
    )
  }

  // 子图：clipPath 裁出放大区域，外框描边居中于「向外扩半个线宽」的矩形（= DOM 的 outline 效果）
  m.insets.forEach((ins, i) => {
    const id = `inset-${i}`
    parts.push(`<clipPath id="${id}"><rect x="${n(ins.x)}" y="${n(ins.y)}" width="${n(ins.w)}" height="${n(ins.h)}"/></clipPath>`)
  })
  m.insets.forEach((ins, i) => {
    parts.push(
      `<g clip-path="url(#inset-${i})"><image xlink:href="${image.dataUrl}" x="${n(ins.imgX)}" y="${n(ins.imgY)}" width="${n(ins.imgW)}" height="${n(ins.imgH)}" preserveAspectRatio="none"/></g>`,
    )
    if (lw > 0) {
      parts.push(
        `<rect x="${n(ins.x - lw / 2)}" y="${n(ins.y - lw / 2)}" width="${n(ins.w + lw)}" height="${n(ins.h + lw)}" fill="none" stroke="${esc(ins.color)}" stroke-width="${n(lw)}"/>`,
      )
    }
  })

  // 标注：白色衬边保证在任何底色上可读。分两层 <text>：底层只描边，上层只填充（等价于 paint-order: stroke）
  const halo = m.fontSize * 0.18
  for (const l of m.labels) {
    const attrs = `x="${n(l.x)}" y="${n(l.y)}" font-family="${esc(LABEL_FONT)}" font-size="${n(m.fontSize)}"`
    const text = esc(l.text)
    parts.push(`<text ${attrs} fill="none" stroke="#ffffff" stroke-width="${n(halo)}" stroke-linejoin="round">${text}</text>`)
    parts.push(`<text ${attrs} fill="${esc(m.labelColor)}" stroke="none">${text}</text>`)
  }

  parts.push('</svg>')
  return { svg: parts.join('\n'), width: m.width, height: m.height, unit }
}

/** 把已加载的图片（blob: URL）转成 data: URL，供 SVG 内嵌 */
export async function imageDataUrl(image) {
  if (image.dataUrl) return image.dataUrl
  const res = await fetch(image.url)
  const blob = await res.blob()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('读取图片数据失败'))
    reader.readAsDataURL(blob)
  })
}

/**
 * 浏览器原生 SVG → PNG。先把 SVG 装进 <img>，再一次性 drawImage 到同尺寸画布并导出。
 * 这是项目中唯一使用 <canvas> 的位置，仅作光栅化，不做任何绘制。
 */
export function rasterizeSvg(svg, width, height) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(width)
        canvas.height = Math.round(height)
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        canvas.toBlob((blob) => {
          URL.revokeObjectURL(url)
          if (blob) resolve(blob)
          else reject(new Error('PNG 编码失败'))
        }, 'image/png')
      } catch (err) {
        URL.revokeObjectURL(url)
        reject(err)
      }
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('SVG 光栅化失败'))
    }
    img.src = url
  })
}

/** 时间戳：20251225-143012 */
export function formatTimestamp(d = new Date()) {
  const p = (v) => String(v).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

/** plotbuddy-{x}-{timestamp}.png */
export function exportFilename(x, timestamp) {
  return `plotbuddy-${x}-${timestamp}.png`
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
