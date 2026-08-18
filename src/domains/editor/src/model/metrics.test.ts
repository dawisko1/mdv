import { measureDocument } from './metrics'

const DOCUMENT = `<guide lang="en">
  <chapter id="intro" title="Introduction">
    <para>The quick brown fox.</para>
    <para>Jumps over the lazy dog.</para>
  </chapter>
  <appendix />
</guide>
`

describe('measuring a document', () => {
  it('counts every character, markup included', () => {
    expect(measureDocument(DOCUMENT).characters).toBe(DOCUMENT.length)
  })

  it('counts the words of the prose, not of the markup', () => {
    // `The quick brown fox.` and `Jumps over the lazy dog.` — nine words.
    // An element name is not a word anyone means when they ask for a word count.
    expect(measureDocument(DOCUMENT).words).toBe(9)
  })

  it('counts the lines', () => {
    expect(measureDocument(DOCUMENT).lines).toBe(7)
  })

  it('counts a line without a trailing break', () => {
    expect(measureDocument('<a />').lines).toBe(1)
    expect(measureDocument('<a />\n<b />').lines).toBe(2)
  })

  it('counts opening and self-closing tags as elements', () => {
    // guide, chapter, para, para, appendix — closing tags are not elements of
    // their own.
    expect(measureDocument(DOCUMENT).tags).toBe(5)
  })

  it('counts how many different elements are used', () => {
    expect(measureDocument(DOCUMENT).elementNames).toBe(4)
  })

  it('counts attributes across every tag', () => {
    expect(measureDocument(DOCUMENT).attributes).toBe(3)
  })

  it('leaves markup out of the prose length', () => {
    const metrics = measureDocument(DOCUMENT)
    expect(metrics.textCharacters).toBe('The quick brown fox. Jumps over the lazy dog.'.length)
  })

  it('estimates the tokens a model would spend', () => {
    // An estimate, and it says so wherever it is shown: every model tokenises
    // differently, so a number presented as exact would be a lie someone
    // budgets against.
    const metrics = measureDocument(DOCUMENT)
    expect(metrics.estimatedTokens).toBeGreaterThan(DOCUMENT.length / 5)
    expect(metrics.estimatedTokens).toBeLessThan(DOCUMENT.length / 2)
  })

  it('measures an empty document as one empty line', () => {
    expect(measureDocument('')).toMatchObject({ characters: 0, words: 0, lines: 1, tags: 0 })
  })

  it('measures a document that does not parse', () => {
    // The normal state of a document being typed into, and exactly when someone
    // glances at a word count.
    expect(measureDocument('<guide><chapter>text').tags).toBe(2)
  })
})
