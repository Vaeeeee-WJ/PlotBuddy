/**
 * 图片本地加载：只用 URL.createObjectURL，图片永不离开浏览器。
 * 调用方负责在替换/卸载时调用 revoke() 释放对象 URL。
 */

export const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp']
export const ACCEPT_ATTR = 'image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp'

/**
 * 校验文件类型（优先看 MIME，缺失时退回扩展名）。
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function validateImageFile(file) {
  if (!file) return { ok: false, reason: '没有选择文件' }
  const type = (file.type || '').toLowerCase()
  if (type) {
    return ACCEPTED_TYPES.includes(type)
      ? { ok: true }
      : { ok: false, reason: '仅支持 PNG、JPG、WebP 格式' }
  }
  const ext = file.name.split('.').pop().toLowerCase()
  return ['png', 'jpg', 'jpeg', 'webp'].includes(ext)
    ? { ok: true }
    : { ok: false, reason: '无法识别的文件类型' }
}

/**
 * 加载图片文件并探测原始尺寸。
 * @returns {Promise<{ url: string, width: number, height: number, name: string, size: number }>}
 */
export function loadImageFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.decoding = 'async'

    img.onload = () => {
      // 宽高为 0 说明文件损坏或是 SVG 等不支持的内容
      if (!img.naturalWidth || !img.naturalHeight) {
        URL.revokeObjectURL(url)
        reject(new Error('无法读取图片尺寸，文件可能已损坏'))
        return
      }
      resolve({
        url,
        width: img.naturalWidth,
        height: img.naturalHeight,
        name: file.name,
        size: file.size,
      })
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('图片解码失败'))
    }
    img.src = url
  })
}

export function revokeImage(loaded) {
  if (loaded?.url) URL.revokeObjectURL(loaded.url)
}

/** 人类可读的文件大小 */
export function formatBytes(n) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}
