import { measureDocument } from './metrics'

const DOCUMENT = `# Guide

## Introduction

The quick brown fox, see [[other]].
Jumps over the [lazy dog](dog.md).

\`\`\`js
x
\`\`\`
`

describe('measuring a document', () => {
  it('counts every character, markup included', () => {
    expect(measureDocument(DOCUMENT).characters).toBe(DOCUMENT.length)
  })

  it('counts the words of the prose, not of the markup', () => {
    // Guide, Introduction, the two sentences and the link targets — the syntax
    // around them is not a word anyone means when they ask for a word count.
    expect(measureDocument(DOCUMENT).words).toBe(15)
  })

  it('counts the lines', () => {
    expect(measureDocument(DOCUMENT).lines).toBe(10)
  })

  it('counts a line without a trailing break', () => {
    expect(measureDocument('# A').lines).toBe(1)
    expect(measureDocument('# A\nB').lines).toBe(2)
  })

  it('counts the headings', () => {
    expect(measureDocument(DOCUMENT).headings).toBe(2)
  })

  it('counts wiki and inline links', () => {
    expect(measureDocument(DOCUMENT).links).toBe(2)
  })

  it('counts fenced code blocks', () => {
    expect(measureDocument(DOCUMENT).codeBlocks).toBe(1)
  })

  it('leaves syntax out of the prose length', () => {
    expect(measureDocument('# Title\n\n**Bold** text.').textCharacters).toBe(
      'Title Bold text.'.length,
    )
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
    expect(measureDocument('')).toMatchObject({ characters: 0, words: 0, lines: 1, headings: 0 })
  })

  it('measures a document that does not parse', () => {
    // The normal state of a document being typed into, and exactly when someone
    // glances at a word count.
    expect(measureDocument('# Open\n\n```\nnever closed').codeBlocks).toBe(1)
  })
})
