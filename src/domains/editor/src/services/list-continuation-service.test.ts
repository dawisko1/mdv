import { ListContinuationService } from './list-continuation-service'
import { MarkdownParser } from './markdown-parser'
import { PairMatcher } from './pair-matcher'
import { TaskListService } from './task-list-service'

const parser = new MarkdownParser()
const lists = new ListContinuationService()

/** Applies the edit Enter stands for at the `|` marker, returning the text and caret. */
function enter(withCaret: string): string | null {
  const offset = withCaret.indexOf('|')
  const source = withCaret.replace('|', '')
  const edit = lists.resolve(parser.parse(source), offset)
  if (!edit) {
    return null
  }
  const [first, ...rest] = edit.removals
  let text = source
  for (const removal of [...rest].reverse()) {
    text = text.slice(0, removal.start) + text.slice(removal.end)
  }
  const at = first ?? { start: offset, end: offset }
  text = text.slice(0, at.start) + edit.insert + text.slice(at.end)
  return `${text.slice(0, edit.caret)}|${text.slice(edit.caret)}`
}

describe('pressing Enter in a list', () => {
  it('starts the next bullet', () => {
    expect(enter('- one|')).toBe('- one\n- |')
  })

  it('numbers the next ordered item', () => {
    expect(enter('  9) nine|')).toBe('  9) nine\n  10) |')
  })

  it('starts the next task unticked', () => {
    expect(enter('- [x] done|')).toBe('- [x] done\n- [ ] |')
  })

  it('ends the list on an empty item', () => {
    expect(enter('- one\n- |')).toBe('- one\n|')
  })

  it('is a plain line break right after the marker of an item with text', () => {
    expect(enter('- |text')).toBeNull()
  })

  it('continues a quote', () => {
    expect(enter('> said|')).toBe('> said\n> |')
  })

  it('is just Enter in prose and in code', () => {
    expect(enter('Plain|')).toBeNull()
    expect(enter('```\n- not a list|\n```')).toBeNull()
  })
})

describe('ticking a task', () => {
  it('flips the box of the task at a position', () => {
    const source = '- [ ] one\n- plain\n- [x] two\n'
    const tree = parser.parse(source)
    const tasks = new TaskListService()

    const first = tasks.toggle(tree, 0)!
    const second = tasks.toggle(tree, 1)!

    expect(source.slice(first.removals[0]!.start, first.removals[0]!.end)).toBe(' ')
    expect(first.insert).toBe('x')
    expect(source.slice(second.removals[0]!.start, second.removals[0]!.end)).toBe('x')
    expect(second.insert).toBe(' ')
    expect(tasks.toggle(tree, 2)).toBeNull()
  })
})

describe('ticking the boxes the preview shows', () => {
  it('counts a task inside a quote, and not a box with no space after it', () => {
    const source = '- [x]not a task\n\n> - [ ] quoted\n\n- [ ] last\n'
    const tasks = new TaskListService()
    const tree = parser.parse(source)

    const first = tasks.toggle(tree, 0)!
    const second = tasks.toggle(tree, 1)!

    expect(source.slice(0, first.removals[0]!.start)).toBe('- [x]not a task\n\n> - [')
    expect(source.slice(0, second.removals[0]!.start)).toBe(
      source.slice(0, source.lastIndexOf('[ ]') + 1),
    )
    expect(tasks.toggle(tree, 2)).toBeNull()
  })
})

describe('matching code fences', () => {
  it('pairs the fences of the block the caret is on', () => {
    const source = 'Text\n\n```js\ncode\n```\n'
    const match = new PairMatcher().match(parser.parse(source), source.indexOf('```js') + 2)

    expect(match?.name).toBe('js')
    expect(source.slice(match!.close.start, match!.close.end)).toBe('```')
  })
})
