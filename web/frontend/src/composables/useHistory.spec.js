import { describe, it, expect } from 'vitest'
import { useHistory } from './useHistory'

describe('useHistory', () => {
  it('seeds the initial state and tracks commits', () => {
    const h = useHistory({ n: 0 })
    expect(h.canUndo.value).toBe(false)
    h.commit({ n: 1 })
    expect(h.present.value.n).toBe(1)
    expect(h.canUndo.value).toBe(true)
    h.undo()
    expect(h.present.value.n).toBe(0)
    expect(h.canUndo.value).toBe(false)
    expect(h.canRedo.value).toBe(true)
    h.redo()
    expect(h.present.value.n).toBe(1)
  })
})
