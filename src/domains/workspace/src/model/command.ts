/**
 * An action offered by the command palette and the keyboard.
 */
export interface Command {
  /** Stable identifier, for instance, `editor.format`. */
  readonly id: string
  /** Label shown in the palette. */
  readonly title: string
  /** Group the command is listed under. */
  readonly category: string
  /** Key chord bound to the command, in CodeMirror notation. */
  readonly keybinding?: string

  /**
   * Runs the command.
   *
   * @returns A promise is resolved once the command is finished, when asynchronous.
   */
  run(): void | Promise<void>
}
