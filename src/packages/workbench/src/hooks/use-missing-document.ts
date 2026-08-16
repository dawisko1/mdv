import { useCallback } from 'react'
import { Events, EventTokens } from '@xmled/events/abstractions'
import { StorageTokens, baseName, parentOf } from '@xmled/storage/abstractions'
import { WorkspaceTokens } from '@xmled/workspace/abstractions'
import { useService } from '../container/container-context'

/**
 * Creates the document a broken reference points at.
 *
 * The one resolution for a broken link that involves no guessing: the author
 * named a document, and this writes the document they named. Rewriting the
 * reference to something that already exists remains off the table, because
 * only the author knows which document was meant (ADR 022).
 *
 * Nothing here touches a file. It issues a create intent to the storage domain
 * and announces the outcome; whether that becomes a toast is the notification
 * bridge's decision, not this hook's.
 *
 * @returns A function taking the path the missing document should occupy.
 */
export function useCreateMissingDocument(): (path: string) => Promise<boolean> {
  const storage = useService(StorageTokens.Facade)
  const workspace = useService(WorkspaceTokens.Facade)
  const events = useService(EventTokens.Bus)

  return useCallback(
    async (path: string): Promise<boolean> => {
      const name = baseName(path)
      const created = await storage.create({
        parentPath: parentOf(path),
        name,
        kind: 'file',
        contents: stub(name),
      })
      if (!created.ok) {
        events.publish(Events.MessageRaised, {
          tone: 'warning',
          title: 'Could not create that document',
          detail: created.error.message,
          code: 'LINKS',
        })
        return false
      }
      events.publish(Events.MessageRaised, {
        tone: 'success',
        title: `Created ${name}`,
        detail: 'The broken reference now points at a real document.',
        code: 'LINKS',
      })
      await workspace.refreshFiles()
      await workspace.openPath(created.value.path)
      return true
    },
    [storage, workspace, events],
  )
}

/** Contents a resolved document starts with, so it opens as valid markup. */
function stub(name: string): string {
  const root = name.replace(/\.xml$/i, '').replace(/[^A-Za-z0-9_-]/g, '-') || 'document'
  return `<${root}>\n</${root}>\n`
}
