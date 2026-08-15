/**
 * A small, well-formed document used across the suites.
 */
export const guideDocument = `<guide id="guide">
  <title>Getting started</title>
  <section id="intro">
    <title>Introduction</title>
    <body>The editor opens XML documents and links them together.</body>
  </section>
  <section id="linking">
    <title>Linking</title>
    <body>Write a reference element to point at another document.</body>
  </section>
</guide>
`

/**
 * A document linking into {@link guideDocument}, with one broken target.
 */
export const notesDocument = `<notes id="notes">
  <title>Notes</title>
  <entry>
    <reference to="guide#intro" />
    <body>Read the introduction first.</body>
  </entry>
  <entry>
    <reference to="missing#anchor" />
  </entry>
</notes>
`

/**
 * A document with the mistakes the language check is expected to catch.
 */
export const proseDocument = `<note>
  <body>this sentence starts lower case and has a a repeated word.</body>
  <body>Please seperate the sections and open a element.</body>
</note>
`

/**
 * A workspace laid out on a disk, keyed by an absolute path.
 */
export const workspaceFiles: Readonly<Record<string, string>> = {
  '/w/guide.xml': guideDocument,
  '/w/notes.xml': notesDocument,
  '/w/chapters/prose.xml': proseDocument,
}
