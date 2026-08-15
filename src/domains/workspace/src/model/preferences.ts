/**
 * Color scheme of the application.
 */
export type ThemeName = 'light' | 'dark' | 'system'

/**
 * User settings, stored per machine.
 */
export interface Preferences {
  /** Colour scheme. */
  readonly theme: ThemeName
  /** Editor font size in pixels. */
  readonly fontSize: number
  /** Text used for one indentation level. */
  readonly indent: string
  /** True when long lines wrap instead of scrolling. */
  readonly wordWrap: boolean
  /** True when prose is checked for English mistakes. */
  readonly languageCheck: boolean
  /** True when documents are formatted on save. */
  readonly formatOnSave: boolean
  /** True when the file tree is visible. */
  readonly showFileTree: boolean
  /** True when the graph panel is visible. */
  readonly showGraph: boolean
}

/**
 * Settings applied on a fresh installation.
 */
export const defaultPreferences: Preferences = {
  theme: 'system',
  fontSize: 14,
  indent: '  ',
  wordWrap: true,
  languageCheck: true,
  formatOnSave: false,
  showFileTree: true,
  showGraph: false,
}
