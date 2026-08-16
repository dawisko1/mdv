import { settle, type Simulated } from './graph-simulation'

const bounds = { width: 320, height: 320 }

const graph: Simulated = {
  nodes: [
    { id: 'a', degree: 1 },
    { id: 'b', degree: 1 },
  ],
  edges: [{ from: 'a', to: 'b' }],
}

const at = (x: number, y: number): { x: number; y: number } => ({ x, y })

describe('relaxing the layout', () => {
  it('pushes two nodes sitting on top of each other apart', () => {
    const stacked = new Map([
      ['a', at(160, 160)],
      ['b', at(160, 160)],
    ])

    const next = settle(graph, stacked, bounds, 1, null)

    // Without a floor on the distance this divides by zero and flings them
    // out of the panel; with one they simply separate.
    const moved = Math.hypot(
      next.get('a')!.x - next.get('b')!.x,
      next.get('a')!.y - next.get('b')!.y,
    )
    expect(moved).toBeGreaterThan(0)
    expect(Number.isFinite(moved)).toBe(true)
  })

  it('pulls two far-apart connected nodes together', () => {
    const spread = new Map([
      ['a', at(40, 160)],
      ['b', at(280, 160)],
    ])

    const next = settle(graph, spread, bounds, 1, null)

    const before = 240
    const after = Math.abs(next.get('a')!.x - next.get('b')!.x)
    expect(after).toBeLessThan(before)
  })

  it('never moves the node the user is holding', () => {
    const positions = new Map([
      ['a', at(40, 40)],
      ['b', at(280, 280)],
    ])

    const next = settle(graph, positions, bounds, 1, 'a')

    expect(next.get('a')).toEqual(at(40, 40))
    expect(next.get('b')).not.toEqual(at(280, 280))
  })

  it('keeps every node on the canvas', () => {
    const escaping = new Map([
      ['a', at(-500, -500)],
      ['b', at(900, 900)],
    ])

    const next = settle(graph, escaping, bounds, 1, null)

    for (const position of next.values()) {
      expect(position.x).toBeGreaterThanOrEqual(0)
      expect(position.x).toBeLessThanOrEqual(bounds.width)
      expect(position.y).toBeGreaterThanOrEqual(0)
      expect(position.y).toBeLessThanOrEqual(bounds.height)
    }
  })

  it('settles: a smaller alpha moves things less', () => {
    const positions = new Map([
      ['a', at(40, 160)],
      ['b', at(280, 160)],
    ])

    const far = settle(graph, positions, bounds, 1, null)
    const near = settle(graph, positions, bounds, 0.05, null)

    const movedFar = Math.abs(far.get('a')!.x - 40)
    const movedNear = Math.abs(near.get('a')!.x - 40)
    expect(movedNear).toBeLessThan(movedFar)
  })

  it('ignores a node it has no position for', () => {
    const partial = new Map([['a', at(100, 100)]])

    expect(() => settle(graph, partial, bounds, 1, null)).not.toThrow()
  })

  it('leaves a self-referencing edge alone rather than dividing by zero', () => {
    const looping: Simulated = { nodes: [{ id: 'a', degree: 2 }], edges: [{ from: 'a', to: 'a' }] }

    const next = settle(looping, new Map([['a', at(100, 100)]]), bounds, 1, null)

    expect(Number.isFinite(next.get('a')!.x)).toBe(true)
  })
})
