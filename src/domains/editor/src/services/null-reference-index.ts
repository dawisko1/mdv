import type { ReferenceIndexPort } from '../contracts'
import type { DocumentDescriptor } from '../model'

/**
 * Reference index used when no link viewer is installed.
 *
 * Keeping a null implementation bound by default lets the editor domain be
 * consumed on its own — by Storybook or by a unit test — without the graph.
 */
export class NullReferenceIndex implements ReferenceIndexPort {
  /** {@inheritDoc ReferenceIndexPort.documents} */
  public documents(): readonly DocumentDescriptor[] {
    return []
  }

  /** {@inheritDoc ReferenceIndexPort.anchors} */
  public anchors(): readonly string[] {
    return []
  }
}
