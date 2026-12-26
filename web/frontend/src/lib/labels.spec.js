import { describe, it, expect } from 'vitest'
import { labelText, toRoman, labelFontSize, LABEL_STYLES } from './labels'

describe('toRoman', () => {
  it('converts the numbers a figure will ever need', () => {
    expect([1, 2, 3, 4, 5].map(toRoman)).toEqual(['I', 'II', 'III', 'IV', 'V'])
  })

  it('handles subtractive notation and larger values', () => {
    expect(toRoman(9)).toBe('IX')
    expect(toRoman(14)).toBe('XIV')
    expect(toRoman(40)).toBe('XL')
    expect(toRoman(1994)).toBe('MCMXCIV')
  })

  it('never returns an empty string for junk input', () => {
    expect(toRoman(0)).toBe('I')
    expect(toRoman(-3)).toBe('I')
    expect(toRoman(2.7)).toBe('II')
  })
})

describe('labelText', () => {
  it('numbers from (1): index 0 is the original image', () => {
    expect(labelText(0)).toBe('(1)')
    expect(labelText(1)).toBe('(2)')
    expect(labelText(4)).toBe('(5)')
  })

  it('supports the three selectable styles', () => {
    expect([0, 1, 2].map((k) => labelText(k, 'numeric'))).toEqual(['(1)', '(2)', '(3)'])
    expect([0, 1, 2].map((k) => labelText(k, 'alpha'))).toEqual(['(a)', '(b)', '(c)'])
    expect([0, 1, 2].map((k) => labelText(k, 'roman'))).toEqual(['(I)', '(II)', '(III)'])
  })

  it('falls back to numeric for an unknown style', () => {
    expect(labelText(2, 'whatever')).toBe('(3)')
  })

  it('matches the sample text shown in the style selector', () => {
    for (const st of LABEL_STYLES) {
      expect(labelText(0, st.value) + ' ' + labelText(1, st.value) + ' ' + labelText(2, st.value)).toBe(st.label)
    }
  })
})

describe('labelFontSize', () => {
  it('scales with the figure width', () => {
    expect(labelFontSize(1000)).toBe(22)
    expect(labelFontSize(3000)).toBe(66)
  })

  it('keeps a readable minimum on tiny figures', () => {
    expect(labelFontSize(200)).toBe(10)
    expect(labelFontSize(0)).toBe(10)
  })
})
