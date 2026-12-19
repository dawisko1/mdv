import { Registry } from '@mdv/ioc'
import type { DiagnosticProvider } from '../contracts'
import { DiagnosticService, SyntaxDiagnosticProvider } from './diagnostic-service'
import { MarkdownParser } from './markdown-parser'

const parser = new MarkdownParser()

/** Codes reported for a source, read either as a whole document or a fragment. */
function codes(source: string, partial: boolean): string[] {
  const providers = new Registry<DiagnosticProvider>()
  providers.add(new SyntaxDiagnosticProvider())
  return new DiagnosticService(providers)
    .collect({ documentId: 'doc', source, tree: parser.parse(source), partial })
    .map((finding) => finding.code ?? '')
}

/** The head of a large document: a code block opened and closed further on. */
const HEAD = '# Notes\n\nSome prose.\n\n```js\nconst a = 1\n'

describe('checking a window of a document', () => {
  /*
   * A window that ends inside a code block is cut by the boundary, not broken.
   * Reporting the fence as unclosed would be reporting the window, not the file.
   */
  it('does not claim a fence is unclosed when reading the head', () => {
    expect(codes(HEAD, false)).toContain('unclosed-fence')
    expect(codes(HEAD, true)).not.toContain('unclosed-fence')
  })

  it('does not call a local anchor unknown when its heading may be outside the window', () => {
    const source = 'See [below](#later).\n'

    expect(codes(source, false)).toContain('unknown-local-anchor')
    expect(codes(source, true)).not.toContain('unknown-local-anchor')
  })

  it('still reports a document read whole', () => {
    expect(codes('```\ncode\n', false)).toContain('unclosed-fence')
  })

  it('says nothing about a fragment that is fine', () => {
    expect(codes('- one\n- two\n', true)).toEqual([])
  })

  it('keeps reporting what a fragment gets genuinely wrong', () => {
    // Only completeness is suppressed. A heading without its space is as wrong
    // inside a window as anywhere.
    expect(codes('##Heading\n', true)).toEqual(['heading-space'])
  })
})
