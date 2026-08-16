import { DEFAULT_EDGE_THRESHOLD } from './placement'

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
  /**
   * Distance in pixels from a panel's border within which a drop splits the
   * panel instead of adding a tab to it. A wider band is easier to hit with a
   * touchpad; a narrower one makes an accidental split less likely.
   */
  readonly edgeThreshold: number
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
  edgeThreshold: DEFAULT_EDGE_THRESHOLD,
}
