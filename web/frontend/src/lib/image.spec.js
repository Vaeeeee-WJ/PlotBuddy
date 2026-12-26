import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { validateImageFile } from './image'

describe('validateImageFile', () => {
  it('accepts png / jpeg / webp by MIME', () => {
    expect(validateImageFile({ type: 'image/png', name: 'a.png' }).ok).toBe(true)
    expect(validateImageFile({ type: 'image/jpeg', name: 'a.jpg' }).ok).toBe(true)
    expect(validateImageFile({ type: 'image/webp', name: 'a.webp' }).ok).toBe(true)
  })

  it('rejects other types with a reason', () => {
    const r = validateImageFile({ type: 'image/gif', name: 'a.gif' })
    expect(r.ok).toBe(false)
    expect(r.reason).toMatch(/PNG/)
  })

  it('falls back to the extension when MIME is missing', () => {
    expect(validateImageFile({ type: '', name: 'plot.PNG' }).ok).toBe(true)
    expect(validateImageFile({ type: '', name: 'plot.tiff' }).ok).toBe(false)
  })

  it('rejects empty input', () => {
    expect(validateImageFile(null).ok).toBe(false)
  })
})
