import { isWebAddress } from './preview-view'

describe('which links in a note may leave the app', () => {
  it('lets web and mail addresses out', () => {
    expect(isWebAddress('https://example.com/page')).toBe(true)
    expect(isWebAddress('http://example.com')).toBe(true)
    expect(isWebAddress('mailto:someone@example.com')).toBe(true)
  })

  /*
   * A note is untrusted. Resolved against the app's own page, a relative or
   * drive path becomes a file:// address, and a file:// address handed to the
   * operating system runs whatever it names.
   */
  it('keeps files, network shares and other programs in', () => {
    expect(isWebAddress('file:///C:/Windows/System32/calc.exe')).toBe(false)
    expect(isWebAddress('/C:/Windows/System32/calc.exe')).toBe(false)
    expect(isWebAddress('//attacker/share/payload.exe')).toBe(false)
    expect(isWebAddress('docs/spec.pdf')).toBe(false)
    expect(isWebAddress('ms-settings:privacy')).toBe(false)
    expect(isWebAddress('javascript:alert(1)')).toBe(false)
    expect(isWebAddress('')).toBe(false)
  })
})
