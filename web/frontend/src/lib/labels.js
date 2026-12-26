/**
 * 预览 / 导出图上的编号标注。
 * 纯函数：序号 → 文本，以及字号随图宽自适应的规则。预览与导出共用，保证一致。
 */

export const LABEL_STYLES = Object.freeze([
  { value: 'numeric', label: '(1) (2) (3)' },
  { value: 'alpha', label: '(a) (b) (c)' },
  { value: 'roman', label: '(I) (II) (III)' },
])

export const LABEL_FONT = "'Times New Roman', Times, serif"

/** 1 → I，2 → II，4 → IV（上限远大于 5，够用） */
export function toRoman(n) {
  const table = [
    [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
    [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ]
  let v = Math.max(1, Math.floor(n))
  let out = ''
  for (const [num, sym] of table) {
    while (v >= num) {
      out += sym
      v -= num
    }
  }
  return out
}

/**
 * 第 k 个标注的文本（k 从 0 开始：0 = 原图，1..n = 子图）。
 */
export function labelText(k, style = 'numeric') {
  if (style === 'alpha') return `(${String.fromCharCode(97 + (k % 26))})`
  if (style === 'roman') return `(${toRoman(k + 1)})`
  return `(${k + 1})`
}

/**
 * 字号随图宽自适应：约为构图宽度的 2.2%，预览时最小 10px 以保证可读。
 * @param {number} width 构图宽度，单位与调用方一致（预览 = 显示像素，导出 = 输出像素）
 */
export function labelFontSize(width) {
  return Math.max(10, Math.round(width * 0.022))
}
