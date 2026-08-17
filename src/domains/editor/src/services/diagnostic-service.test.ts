import { Registry } from '@xmled/ioc'
import type { DiagnosticProvider } from '../contracts'
import { DiagnosticService, SyntaxDiagnosticProvider } from './diagnostic-service'
import { XmlParser } from './xml-parser'
import { XmlScanner } from './xml-scanner'

const parser = new XmlParser(new XmlScanner())

/** Codes reported for a source, read either as a whole document or a fragment. */
function codes(source: string, partial: boolean): string[] {
  const providers = new Registry<DiagnosticProvider>()
  providers.add(new SyntaxDiagnosticProvider())
  return new DiagnosticService(providers)
    .collect({ documentId: 'doc', source, tree: parser.parse(source), partial })
    .map((finding) => finding.code ?? '')
}

/** The head of a large document: an element opened and not yet closed. */
const HEAD = '<root>\n  <item id="0">\n    <name>first</name>\n  </item>\n'

/** The tail of one: closing tags whose openers are far behind. */
const TAIL = '    <name>last</name>\n  </item>\n</root>\n'

describe('checking a window of a document', () => {
  /*
   * The report: a valid two-gigabyte file whose last line is `</root>` was
   * shown "missing closing tag </root>". The document was never wrong — the
   * check was reading a window as though it were the whole thing.
   */
  it('does not claim the root is unclosed when reading the head', () => {
    expect(codes(HEAD, false)).toContain('missing-close')
    expect(codes(HEAD, true)).not.toContain('missing-close')
  })

  it('does not call a closing tag unexpected when reading the tail', () => {
    expect(codes(TAIL, false)).toContain('unexpected-close')
    expect(codes(TAIL, true)).not.toContain('unexpected-close')
  })

  it('still reports a document read whole', () => {
    // A document that fits is checked exactly as before: completeness is a real
    // property of it, and an unclosed root is a real error.
    expect(codes('<root>\n  <item>\n', false)).toContain('missing-close')
  })

  it('says nothing about a fragment that is structurally fine', () => {
    expect(codes('  <item id="1" />\n  <item id="2" />\n', true)).toEqual([])
  })

  it('keeps reporting what a fragment gets genuinely wrong', () => {
    // Only completeness is suppressed. A malformed tag is as wrong inside a
    // window as anywhere, and staying silent about it would trade one false
    // report for a missing true one.
    const found = codes('  <item id="1"\n  <other />\n', true)

    expect(found.length).toBeGreaterThan(0)
    expect(found).not.toContain('missing-close')
  })
})
