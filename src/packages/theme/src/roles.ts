/**
 * What a colour is *for*.
 *
 * Deliberately not names of colours. `#339989` tells a component nothing about
 * when to use it, and `teal` tells it nothing either — the moment a palette
 * changes, every `teal` in the product is a lie. A role says what the colour
 * is doing to the person looking at it, which survives any repainting.
 *
 * The five foundations are chosen for effect rather than hue:
 *
 * - **anchor** — depth and permanence. The ground everything rests on; the
 *   colour a reader stops falling through.
 * - **scaffold** — neutral structure. Present, unremarkable, holds things
 *   apart without asking for attention.
 * - **vitality** — aliveness and action. Where the eye is meant to go, and
 *   what answers when the user does something.
 * - **serenity** — calm and reassurance. Confirmation, safety, arrival.
 * - **clarity** — the quiet ground prose is read against.
 */
export type Foundation = 'anchor' | 'scaffold' | 'vitality' | 'serenity' | 'clarity'

/**
 * Every role a component may ask for.
 *
 * Each is derived from a foundation, so a palette states five colours and the
 * theme works out the rest. A component names the role and never the source.
 */
export type ColorRole =
  /** Ground of the whole window. */
  | 'ground'
  /** A surface lifted above the ground: a panel, a dialogue. */
  | 'raised'
  /** A surface pushed below it: a sidebar, a gutter. */
  | 'sunken'
  /** Something the pointer is over. */
  | 'hover'
  /** Something being pressed or held open. */
  | 'active'
  /** Lines that separate without dividing attention. */
  | 'edge'
  /** Prose, and anything meant to be read. */
  | 'reading'
  /** Text present but secondary: hints, paths, counts. */
  | 'aside'
  /** Where attention is meant to go, and what answers a click. */
  | 'focus'
  /** Text placed on top of `focus`. */
  | 'onFocus'
  /** Something completed, safe, arrived. */
  | 'assurance'
  /** Something worth a second look before continuing. */
  | 'caution'
  /** Something wrong, or about to destroy work. */
  | 'alarm'
  /** A relationship drawn between two things. */
  | 'connection'
  /** Something referred to that is not there yet. */
  | 'absence'

/** Every role, in a stable order, for anything enumerating them. */
export const colorRoles: readonly ColorRole[] = [
  'ground',
  'raised',
  'sunken',
  'hover',
  'active',
  'edge',
  'reading',
  'aside',
  'focus',
  'onFocus',
  'assurance',
  'caution',
  'alarm',
  'connection',
  'absence',
]
