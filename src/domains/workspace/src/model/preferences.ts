import { DEFAULT_EDGE_THRESHOLD } from './placement'

/**
 * Theme the user chose.
 *
 * An identifier from the theme catalogue, or `system` to follow the platform.
 * Deliberately a plain string: the workspace stores what was chosen and the
 * theme package decides what identifiers exist, so adding a palette never
 * touches this domain.
 */
export type ThemeName = string

/** Width the file tree opens at before the user has dragged it. */
export const DEFAULT_FILE_TREE_WIDTH = 240

/** Narrowest the file tree may be dragged, below which names are unreadable. */
export const MIN_FILE_TREE_WIDTH = 140

/** Widest the file tree may be dragged, so it cannot swallow the editor. */
export const MAX_FILE_TREE_WIDTH = 640

/**
 * Keeps a file tree width inside what the workbench can show.
 *
 * @param width - Width the user dragged to.
 * @returns The width to store.
 */
export function clampFileTreeWidth(width: number): number {
  return Math.round(Math.min(MAX_FILE_TREE_WIDTH, Math.max(MIN_FILE_TREE_WIDTH, width)))
}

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
   * Width of the file tree in pixels.
   *
   * Pixels rather than a fraction: a sidebar holds names, and how much room a
   * name needs does not change when the window is resized.
   */
  readonly fileTreeWidth: number
  /**
   * Distance in pixels from a panel's border within which a drop splits the
   * panel instead of adding a tab to it. A wider band is easier to hit with a
   * touchpad; a narrower one makes an accidental split less likely.
   */
  readonly edgeThreshold: number
  /**
   * Corner notifications gather in.
   *
   * Typed as a plain string union rather than imported, because a preference
   * is a value the workspace stores and the notifications package is free to
   * grow positions the workspace has never heard of.
   */
  readonly notificationEdge: NotificationCorner
}

/**
 * Corner of the window a transient message appears in.
 */
export type NotificationCorner =
  'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right'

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
  fileTreeWidth: DEFAULT_FILE_TREE_WIDTH,
  edgeThreshold: DEFAULT_EDGE_THRESHOLD,
  notificationEdge: 'bottom-right',
}
