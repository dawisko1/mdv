/**
 * Derives the anchor a heading answers to, the way GitHub does.
 *
 * Lower case, punctuation dropped, every space a hyphen. Applying it to a slug
 * returns the slug unchanged, which is what lets an anchor written as heading
 * text (`[[guide#Getting started]]`) and one written as a slug
 * (`guide.md#getting-started`) be compared by slugging both.
 *
 * @param text - Heading text, or an anchor as written in a link.
 * @returns The slug.
 */
export function slugify(text: string): string {
  return safeDecode(text)
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '')
    .replace(/\s/gu, '-')
}

/**
 * Tests whether an anchor names one of a document's headings.
 *
 * @param anchor - Anchor as written in a link.
 * @param slugs - Slugs the document declares.
 * @returns True when the anchor resolves.
 */
export function anchorResolves(anchor: string, slugs: readonly string[]): boolean {
  return slugs.includes(slugify(anchor))
}

/** Decodes `%20` and friends, leaving text that is not valid encoding alone. */
function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}
