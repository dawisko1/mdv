import { readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const WELCOME = `<?xml version="1.0" encoding="UTF-8"?>
<guide id="welcome">
  <title>Welcome to XMLED</title>
  <section id="editing">
    <title>Editing</title>
    <body>
      Type an opening tag and the closing one is written for you. Put the caret
      on a tag name to see its partner highlighted. Press Ctrl+P for the
      command palette, Ctrl+B for the file tree and Ctrl+G for the graph.
    </body>
  </section>
  <section id="linking">
    <title>Linking</title>
    <body>
      Documents are connected with a reference element. Start typing inside the
      quotes below and the editor proposes every document and anchor it knows.
    </body>
    <reference to="notes#first" />
  </section>
  <section id="formatting">
    <title>Formatting</title>
    <body>
      The format command rewrites a document into its canonical shape. It
      refuses to touch a document that does not parse, so nothing is ever moved
      by accident.
    </body>
  </section>
</guide>
`

const NOTES = `<?xml version="1.0" encoding="UTF-8"?>
<notes id="notes">
  <title>Notes</title>
  <entry id="first">
    <body>The first note. The welcome guide points here.</body>
    <reference to="welcome#editing" />
  </entry>
  <entry id="second">
    <body>This entry points at a document that does not exist, so the editor
      underlines it and the graph draws the edge dashed.</body>
    <reference to="missing#anchor" />
  </entry>
</notes>
`

/**
 * Writes two linked documents into an empty workspace.
 *
 * A first launch that opens on a blank window teaches nothing; these two files
 * demonstrate editing, linking, and a broken reference, and are ordinary files
 * the user can delete.
 *
 * @param root - Absolute path of the workspace folder.
 */
export async function seedWorkspace(root: string): Promise<void> {
  const entries = await readdir(root)
  if (entries.length > 0) {
    return
  }
  await writeFile(join(root, 'welcome.xml'), WELCOME, 'utf8')
  await writeFile(join(root, 'notes.xml'), NOTES, 'utf8')
}
