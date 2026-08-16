# ADR 029 [Accepted] - Colour Is Named by Intent

Status: Accepted
Since: 2026-08-16

---

## Proposal

`@xmled/theme` publishes colours by **role** — what the colour is doing to the
person looking at it — never by hue and never by hex. A palette states five
foundations and every other role is derived from them. Applying a theme is an
edge's job.

## Purpose

Components read `--xm-accent`, which says nothing about when to use it, and
themes were two hard-coded blocks of hex in a stylesheet. Adding a palette
meant writing thirty values and hoping they were consistent; adding a role
meant editing every block. Neither survives a product that will be themed by
users.

A colour also carries meaning before it carries information: the ground a
reader stops falling through, the thing that answers a click, the thing that
says it worked. Naming that is what makes a palette portable — a component
asks for reassurance, not for `#7DE2D1`.

## Solves

- A theme is five colours and a sentence. `Forest Adventure` is exactly that.
- A component names what it needs; changing the palette cannot make its
  vocabulary a lie.
- A palette that cannot carry its own text is caught by a test rather than a
  screenshot.
- Preferences can enumerate themes with names and descriptions, which is what a
  settings screen needs (ADR 026's groundwork).

## Considered & Rejected

- **Naming roles after colours** — rejected: `teal` becomes false the first
  time a palette changes, and it never tells a component when to reach for it.
- **A full scale per hue, Radix-style** — rejected as more vocabulary than this
  product has decisions. Fifteen roles cover every component written so far.
- **Leaving the two hex blocks in the stylesheet** — rejected: it cannot be
  enumerated, validated, or offered to a user.
- **Deriving warnings from the palette too** — rejected. A warning that blends
  into the theme has stopped warning, so caution and alarm are pulled towards
  amber and red and only _tinted_ back towards the palette.
- **Applying the theme inside the package** — rejected: custom properties are a
  browser's answer. A phone resolves the same theme and paints differently.

## Choice

Five foundations, chosen for effect rather than hue:

| Foundation   | What it does                           | Forest Adventure     |
| ------------ | -------------------------------------- | -------------------- |
| **anchor**   | depth, permanence, the ground          | Onyx `#131515`       |
| **scaffold** | neutral structure, holds things apart  | Graphite `#2B2C28`   |
| **vitality** | aliveness; where the eye goes          | Verdigris `#339989`  |
| **serenity** | calm, reassurance, arrival             | Pearl Aqua `#7DE2D1` |
| **clarity**  | the quiet ground prose is read against | Snow `#FFFAFB`       |

Fifteen roles are derived: `ground`, `raised`, `sunken`, `hover`, `active`,
`edge`, `reading`, `aside`, `focus`, `onFocus`, `assurance`, `caution`,
`alarm`, `connection`, `absence`.

Two of those exist because the graph needed them and nothing else could say it:
**connection** is a drawn relationship, and **absence** is something referred to
that is not there yet.

Every role is published twice — as `--xm-role-*` for new work and under the
existing `--xm-*` name — so a theme applies to the whole product today and the
old vocabulary retires one component at a time.

## How

```
Theme (5 foundations)  ─resolveTheme─▶  ResolvedTheme (15 roles)
                                              │
                                       themeVariables()
                                              │
                              useTheme() ─▶ custom properties on :root
```

`ThemeService` lists, resolves and checks. `illegible()` returns the roles whose
contrast falls below 4.5:1, and it earns its place: it caught the light palette
shipping white text on a button that could not carry it.

## Impact

- `Preferences.theme` is now a theme identifier or `system`, rather than the
  closed set `light | dark`. The workspace stores what was chosen and the theme
  package decides what exists, so adding a palette never touches that domain.
- The stylesheet's hard-coded blocks remain as the pre-paint default, so the
  window is never unstyled for a frame.
- Roles derived from an overridable role are resolved **before** the override is
  applied. Doing it the other way round is how the light palette ended up
  pairing its text with a colour it had already replaced.

## Metadata

| Date       | Author    | Revision | Related          |
| ---------- | --------- | -------- | ---------------- |
| 2026-08-16 | Core team | 1        | ADR 008, ADR 026 |
