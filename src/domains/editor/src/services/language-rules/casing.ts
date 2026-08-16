/**
 * Upper-cases the first letter of a word.
 *
 * @param word - Word to capitalise.
 * @returns The word with its first letter in upper case.
 */
export function capitalise(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1)
}

/**
 * Rewrites a suggestion so it carries the casing of the word it replaces.
 *
 * Dictionaries hold lower-case entries, so a correction offered for `Teh` at
 * the start of a sentence would otherwise arrive as `the` and quietly undo the
 * capitalisation — a fix that introduces a fresh complaint from another rule.
 *
 * @param original - Word as written by the author.
 * @param suggestion - Replacement proposed by the dictionary.
 * @returns The suggestion cased like the original.
 */
export function matchCase(original: string, suggestion: string): string {
  if (isUpperCase(original)) {
    return suggestion.toUpperCase()
  }
  if (isUpperCase(original.charAt(0))) {
    return capitalise(suggestion)
  }
  return suggestion
}

/** True when the text has letters and none of them are lower case. */
function isUpperCase(text: string): boolean {
  return text.length > 0 && text === text.toUpperCase() && text !== text.toLowerCase()
}
