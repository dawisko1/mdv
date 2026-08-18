import { safeCutOf } from './xml-cut'

/** The two halves a cut produces, for reading an assertion at a glance. */
function split(text: string): [string, string] {
  const at = safeCutOf(text)
  return [text.slice(0, at), text.slice(at)]
}

describe('finding a place to cut a piece of XML', () => {
  /*
   * The report: the problems list was full of "Unterminated tag <met" and
   * "<meta enabled="true" category="mumbo". None of those are documents with a
   * problem in them — they are half a tag, produced by cutting on a byte count.
   */
  it('never cuts inside a tag', () => {
    const [head, tail] = split('<root>\n  <meta enabled="true" category="mum')

    // The cut lands after `<root>`; the whitespace after it is character data
    // and goes with the piece holding the rest of the tag.
    expect(head).toBe('<root>')
    expect(tail).toBe('\n  <meta enabled="true" category="mum')
  })

  it('cuts just after a tag that does close', () => {
    expect(split('<a/><b/><c')).toEqual(['<a/><b/>', '<c'])
  })

  it('is not fooled by a closing bracket inside an attribute value', () => {
    // `<item title="a > b" />` closes at the last bracket, not the first.
    const [head, tail] = split('<item title="a > b" /><next')

    expect(head).toBe('<item title="a > b" />')
    expect(tail).toBe('<next')
  })

  it('is not fooled by a bracket in a single-quoted value', () => {
    expect(split("<item title='a > b' /><next")).toEqual(["<item title='a > b' />", '<next'])
  })

  it('does not cut inside a comment', () => {
    const [head, tail] = split('<a/><!-- a <b/> comment that never')

    expect(head).toBe('<a/>')
    expect(tail).toBe('<!-- a <b/> comment that never')
  })

  it('cuts after a comment that closes', () => {
    expect(split('<!-- done --><a')).toEqual(['<!-- done -->', '<a'])
  })

  it('does not cut inside a CDATA section', () => {
    const [head, tail] = split('<a/><![CDATA[ <not/> markup and no end')

    expect(head).toBe('<a/>')
    expect(tail).toBe('<![CDATA[ <not/> markup and no end')
  })

  it('cuts after a CDATA section that closes', () => {
    expect(split('<![CDATA[ <x/> ]]><a')).toEqual(['<![CDATA[ <x/> ]]>', '<a'])
  })

  it('does not cut inside a processing instruction', () => {
    expect(split('<a/><?php echo "unfinished')).toEqual(['<a/>', '<?php echo "unfinished'])
  })

  /*
   * The second report: the list filled with "A sentence starts with a capital
   * letter" beside `amet, consectetur adipiscing elit.</value>`. Cutting on
   * whitespace inside text keeps the *markup* valid — the parser stops
   * complaining — and then the prose rules start, because a piece beginning
   * mid-sentence is a sentence that starts in lower case.
   */
  it('never cuts inside character data', () => {
    const [head, tail] = split('<p>Lorem ipsum dolor sit amet, consectetur')

    expect(head).toBe('<p>')
    expect(tail).toBe('Lorem ipsum dolor sit amet, consectetur')
  })

  it('keeps a text node whole even when it is the bulk of the piece', () => {
    const [head, tail] = split('<a/><value>Lorem ipsum dolor sit amet.</value>')

    // Both text nodes land intact in one piece: the cut is after `<a/>` or
    // after `</value>`, never in the middle of the prose.
    expect(head).toBe('<a/><value>Lorem ipsum dolor sit amet.</value>')
    expect(tail).toBe('')
  })

  it('reports no cut when the piece is one long run of text', () => {
    // The caller carries it rather than splitting a sentence. A document that
    // is one enormous text node is the case this trades against, and a wrong
    // warning is worse than a large carry.
    expect(safeCutOf('the quick brown fox jumps over the lazy dog')).toBe(0)
  })

  it('reports no cut at all when the piece is one unfinished tag', () => {
    // The caller has to carry it whole rather than guess where it ends.
    expect(safeCutOf('<meta enabled="true" category="mumbo')).toBe(0)
  })

  it('cuts at the very end when the piece is whole', () => {
    const text = '<root><item /></root>'

    expect(safeCutOf(text)).toBe(text.length)
  })
})
