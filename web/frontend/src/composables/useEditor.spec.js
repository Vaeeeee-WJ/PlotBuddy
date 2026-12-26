import { describe, it, expect } from 'vitest'
import { createEditorState } from './useEditor'

function rect(x = 0.1, y = 0.1, w = 0.3, h = 0.3) {
  return { x, y, w, h }
}

describe('editor regions', () => {
  it('starts empty with default params', () => {
    const e = createEditorState()
    expect(e.regions.value).toHaveLength(0)
    expect(e.params.value.regionCount).toBe(1)
    expect(e.params.value.lineWidth).toBe(2)
  })

  it('adds a region and assigns the next palette color', () => {
    const e = createEditorState()
    expect(e.addRegion(rect())).toBe(true)
    expect(e.regions.value).toHaveLength(1)
    expect(e.colorOf(0)).toBe('#E53935')
  })

  it('refuses to add beyond the region count (desktop parity)', () => {
    const e = createEditorState()
    e.addRegion(rect())
    expect(e.isFull.value).toBe(true)
    expect(e.addRegion(rect())).toBe(false)
    expect(e.regions.value).toHaveLength(1)
  })

  it('removes a specific region and shifts colors with it', () => {
    const e = createEditorState()
    e.setRegionCount(3)
    e.addRegion(rect())
    e.addRegion(rect(0.5, 0.5, 0.2, 0.2))
    e.removeRegion(0)
    expect(e.regions.value).toHaveLength(1)
    // 剩下的区域现在使用第 1 个颜色
    expect(e.colorOf(0)).toBe('#E53935')
  })

  it('trims regions when the count is reduced', () => {
    const e = createEditorState()
    e.setRegionCount(3)
    e.addRegion(rect())
    e.addRegion(rect())
    e.setRegionCount(1)
    expect(e.regions.value).toHaveLength(1)
    expect(e.params.value.regionCount).toBe(1)
  })

  it('clamps region count to 1..4', () => {
    const e = createEditorState()
    e.setRegionCount(9)
    expect(e.params.value.regionCount).toBe(4)
    e.setRegionCount(0)
    expect(e.params.value.regionCount).toBe(1)
  })

  it('previews a drag without history, then commits it as one step', () => {
    const e = createEditorState()
    e.addRegion(rect())
    const before = e.canUndo.value

    // 拖动中的多次预览更新
    e.previewRegion(0, rect(0.15, 0.1, 0.3, 0.3))
    e.previewRegion(0, rect(0.2, 0.1, 0.3, 0.3))
    e.previewRegion(0, rect(0.25, 0.1, 0.3, 0.3))
    expect(e.regions.value[0].x).toBeCloseTo(0.25)
    // 预览本身不新增历史
    expect(e.canUndo.value).toBe(before)

    e.finishRegionMove(0, e.regions.value[0], rect(0.1, 0.1, 0.3, 0.3))
    expect(e.regions.value[0].x).toBeCloseTo(0.25)

    // 一次撤销只回到拖动前的位置（而不是删掉整个区域）
    e.undo()
    expect(e.regions.value[0].x).toBeCloseTo(0.1)
    expect(e.regions.value).toHaveLength(1)
  })

  it('restores the original position when a drag ends without movement', () => {
    const e = createEditorState()
    e.addRegion(rect())
    e.previewRegion(0, rect(0.5, 0.5, 0.3, 0.3))
    e.finishRegionMove(0, null, rect(0.1, 0.1, 0.3, 0.3))
    // 没有移动：不产生历史，且位置恢复
    e.undo()
    expect(e.regions.value).toHaveLength(0)
  })
})

describe('editor undo/redo', () => {
  it('undoes and redoes region edits as single steps', () => {
    const e = createEditorState()
    e.setRegionCount(2)
    e.addRegion(rect())
    e.addRegion(rect(0.5, 0.5, 0.1, 0.1))
    expect(e.regions.value).toHaveLength(2)

    // 历史链：初始(count=1) → count=2 → +A → +B
    e.undo()
    expect(e.regions.value).toHaveLength(1)
    e.undo()
    expect(e.regions.value).toHaveLength(0)
    expect(e.params.value.regionCount).toBe(2)
    e.undo()
    expect(e.params.value.regionCount).toBe(1)
    expect(e.canUndo.value).toBe(false)

    e.redo()
    expect(e.params.value.regionCount).toBe(2)
    e.redo()
    expect(e.regions.value).toHaveLength(1)
    e.redo()
    expect(e.regions.value).toHaveLength(2)
    expect(e.canRedo.value).toBe(false)
  })

  it('clears the redo stack on a new commit', () => {
    const e = createEditorState()
    e.addRegion(rect())
    e.undo()
    expect(e.canRedo.value).toBe(true)
    e.addRegion(rect(0.5, 0.5, 0.1, 0.1))
    expect(e.canRedo.value).toBe(false)
  })

  it('undoes parameter changes too', () => {
    const e = createEditorState()
    e.setParam('lineWidth', 6)
    expect(e.params.value.lineWidth).toBe(6)
    e.undo()
    expect(e.params.value.lineWidth).toBe(2)
  })

  it('can undo the very first change back to the initial state', () => {
    const e = createEditorState()
    e.addRegion(rect())
    expect(e.canUndo.value).toBe(true)
    e.undo()
    expect(e.regions.value).toHaveLength(0)
    expect(e.canUndo.value).toBe(false)
  })

  it('does not put the live-preview toggle into history', () => {
    const e = createEditorState()
    e.setLivePreview(false)
    expect(e.params.value.livePreview).toBe(false)
    // 唯一的历史项是初始状态本身；开关没有新增记录
    e.undo()
    expect(e.params.value.livePreview).toBe(true)
    expect(e.canUndo.value).toBe(false)
  })
})

describe('editor colors', () => {
  it('lets each region color be changed independently', () => {
    const e = createEditorState()
    e.setColor(1, '#123456')
    expect(e.colorOf(1)).toBe('#123456')
    expect(e.colorOf(0)).toBe('#E53935')
  })
})
