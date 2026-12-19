import { firstSafeCutOf, safeCutOf } from './markdown-cut'

/** The two halves a cut produces, for reading an assertion at a glance. */
function split(text: string): [string, string] {
  const at = safeCutOf(text)
  return [text.slice(0, at), text.slice(at)]
}

describe('finding a place to cut a piece of Markdown', () => {
  it('cuts after the last blank line', () => {
    expect(split('One.\n\nTwo.\n\nThree is unfin')).toEqual(['One.\n\nTwo.\n\n', 'Three is unfin'])
  })

  /*
   * A piece beginning mid-sentence is a sentence that starts in lower case,
   * and the language rules say so — at a place where the document is fine.
   */
  it('never cuts inside a paragraph', () => {
    expect(safeCutOf('Lorem ipsum dolor sit amet,\nconsectetur adipiscing')).toBe(0)
  })

  it('never cuts inside a code block, even at a blank line', () => {
    const [head, tail] = split('Intro.\n\n```js\nconst a = 1\n\nconst b = 2\n')

    expect(head).toBe('Intro.\n\n')
    expect(tail).toBe('```js\nconst a = 1\n\nconst b = 2\n')
  })

  it('cuts after a code block that closes', () => {
    const text = '```\ncode\n\nmore\n```\n\nAfter.'

    expect(split(text)).toEqual(['```\ncode\n\nmore\n```\n\n', 'After.'])
  })

  it('does not close a backtick fence with tildes', () => {
    expect(safeCutOf('```\n~~~\n\nstill code\n')).toBe(0)
  })

  it('finds the first cut for a sweep working backwards', () => {
    expect(firstSafeCutOf('tail of a sentence.\n\nNext.\n')).toBe('tail of a sentence.\n\n'.length)
    expect(firstSafeCutOf('no blank line here')).toBe(-1)
  })
})
