import { resolvePlacement } from '@xmled/workspace'
import type { Bounds } from '../../model'

const panel: Bounds = { x: 0, y: 0, width: 400, height: 300 }

describe('resolvePlacement', () => {
  it('opens in the panel when the drop lands well inside it', () => {
    expect(resolvePlacement('p1', panel, { x: 200, y: 150 })).toEqual({
      kind: 'panel',
      panelId: 'p1',
    })
  })

  it('splits against whichever side the drop is near', () => {
    expect(resolvePlacement('p1', panel, { x: 10, y: 150 })).toEqual({
      kind: 'edge',
      panelId: 'p1',
      edge: 'left',
    })
    expect(resolvePlacement('p1', panel, { x: 395, y: 150 })).toMatchObject({ edge: 'right' })
    expect(resolvePlacement('p1', panel, { x: 200, y: 8 })).toMatchObject({ edge: 'top' })
    expect(resolvePlacement('p1', panel, { x: 200, y: 292 })).toMatchObject({ edge: 'bottom' })
  })

  it('treats the threshold as inclusive', () => {
    expect(resolvePlacement('p1', panel, { x: 20, y: 150 })).toMatchObject({ kind: 'edge' })
    expect(resolvePlacement('p1', panel, { x: 21, y: 150 })).toMatchObject({ kind: 'panel' })
  })

  it('accepts a drop a little outside the panel', () => {
    expect(resolvePlacement('p1', panel, { x: -4, y: 150 })).toMatchObject({ edge: 'left' })
  })

  it('honours a bounds origin that is not zero', () => {
    const offset: Bounds = { x: 1000, y: 500, width: 400, height: 300 }

    expect(resolvePlacement('p1', offset, { x: 1005, y: 650 })).toMatchObject({ edge: 'left' })
    expect(resolvePlacement('p1', offset, { x: 1200, y: 650 })).toMatchObject({ kind: 'panel' })
  })

  it('resolves a corner deterministically', () => {
    expect(resolvePlacement('p1', panel, { x: 5, y: 5 })).toMatchObject({ edge: 'left' })
  })

  it('accepts a threshold of its own', () => {
    expect(resolvePlacement('p1', panel, { x: 40, y: 150 }, 60)).toMatchObject({ edge: 'left' })
  })
})
