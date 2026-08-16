import { InMemoryIndexStore } from '@xmled/indexer'

describe('the index store', () => {
  it('counts a term once per occurrence', () => {
    const store = new InMemoryIndexStore()

    store.replace('a', [
      { kind: 'element', term: 'item' },
      { kind: 'element', term: 'item' },
      { kind: 'element', term: 'root' },
    ])

    expect(store.query({ kind: 'element' })).toEqual([
      { term: 'item', occurrences: 2 },
      { term: 'root', occurrences: 1 },
    ])
  })

  it('honours the weight an entry carries', () => {
    const store = new InMemoryIndexStore()

    store.replace('a', [{ kind: 'element', term: 'item', weight: 5 }])

    expect(store.query({ kind: 'element' })[0]?.occurrences).toBe(5)
  })

  it('answers a scoped query with the terms of that scope alone', () => {
    const store = new InMemoryIndexStore()

    store.replace('a', [
      { kind: 'child', term: 'name', context: 'item' },
      { kind: 'child', term: 'price', context: 'order' },
    ])

    expect(store.query({ kind: 'child', context: 'item' }).map((found) => found.term)).toEqual([
      'name',
    ])
  })

  it('still answers the unscoped query with everything', () => {
    const store = new InMemoryIndexStore()

    store.replace('a', [
      { kind: 'child', term: 'name', context: 'item' },
      { kind: 'child', term: 'price', context: 'order' },
    ])

    expect(store.query({ kind: 'child' }).map((found) => found.term)).toEqual(['name', 'price'])
  })

  it('leaves no trace of a resource it has dropped', () => {
    const store = new InMemoryIndexStore()
    store.replace('a', [{ kind: 'element', term: 'item' }])
    store.replace('b', [{ kind: 'element', term: 'item' }])

    store.remove('a')

    expect(store.query({ kind: 'element' })).toEqual([{ term: 'item', occurrences: 1 }])
    expect(store.resources()).toBe(1)
  })

  it('forgets a term entirely once its last resource is gone', () => {
    const store = new InMemoryIndexStore()
    store.replace('a', [{ kind: 'element', term: 'item' }])

    store.remove('a')

    expect(store.query({ kind: 'element' })).toEqual([])
    expect(store.terms()).toBe(0)
  })

  it('replaces rather than accumulates when a resource is indexed again', () => {
    const store = new InMemoryIndexStore()
    store.replace('a', [{ kind: 'element', term: 'item' }])

    store.replace('a', [{ kind: 'element', term: 'order' }])

    expect(store.query({ kind: 'element' }).map((found) => found.term)).toEqual(['order'])
  })

  it('caps an answer at the requested limit', () => {
    const store = new InMemoryIndexStore()
    store.replace('a', [
      { kind: 'element', term: 'a' },
      { kind: 'element', term: 'b' },
      { kind: 'element', term: 'c' },
    ])

    expect(store.query({ kind: 'element', limit: 2 })).toHaveLength(2)
  })

  it('answers an unknown kind with nothing', () => {
    expect(new InMemoryIndexStore().query({ kind: 'nothing' })).toEqual([])
  })
})
