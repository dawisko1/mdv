import { readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const WELCOME = `# Welcome to mdv

An editor for a folder of Markdown notes: write on the left, read on the right,
and see how your notes link together.

## Getting around

- Press **Ctrl+E** to switch between the source and the preview.
- Press **Ctrl+Shift+O** for the outline of headings.
- Press **Ctrl+P** for every command.
- Split a panel to keep the source and the preview side by side.

## Linking

Link a note with [[notes]] or with a relative link such as [the notes](notes.md).
A link can point at a heading too: [[notes#Ideas]].

Open the graph from the command palette to see every link at once. A link to a
note that does not exist yet, like [[someday]], is drawn as a grey node: click
it to create the note.

## Writing

- [x] Lists continue when you press Enter
- [ ] Tick this box in the preview
- Code blocks are highlighted in their own language:

\`\`\`ts
const greeting: string = 'hello'
\`\`\`

Typos are underlined as you type, and **Fix all** corrects the ones it can.
`

const NOTES = `# Notes

Back to the [[welcome]] page.

## Ideas

Tag a note with #ideas and the tag completes everywhere else.

## Questions

What should the next note be about?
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
  await writeFile(join(root, 'welcome.md'), WELCOME, 'utf8')
  await writeFile(join(root, 'notes.md'), NOTES, 'utf8')
}
