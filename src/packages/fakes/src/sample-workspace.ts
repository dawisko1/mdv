/**
 * A small, well formed document.
 */
export const guideDocument = `# Getting started

## Introduction

The editor opens Markdown documents and links them together.

## Linking

Write a wiki link to point at another document.
`

/**
 * A document linking into {@link guideDocument}, with one broken target.
 */
export const notesDocument = `# Notes

- See [[guide#Introduction]] first.
- Then read [[missing#anchor]].
`

/**
 * A document carrying the mistakes the language check is expected to catch.
 */
export const proseDocument = `# Prose

this sentence starts lower case and has a a repeated word.

Please seperate the sections and open a element.
`

/**
 * A workspace laid out on disk, keyed by absolute path.
 *
 * Every consumer of the fakes shares this corpus, so a story, a test and a
 * demo all show the same documents.
 */
export const sampleWorkspace: Readonly<Record<string, string>> = {
  '/w/guide.md': guideDocument,
  '/w/notes.md': notesDocument,
  '/w/chapters/prose.md': proseDocument,
}

/**
 * Absolute path the sample workspace hangs below.
 */
export const sampleWorkspaceRoot = '/w'
