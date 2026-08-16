import {
  ThemeService,
  contrast,
  forestAdventure,
  mix,
  resolveTheme,
  themeVariables,
  themes,
} from '@xmled/theme'

describe('resolving a palette into roles', () => {
  it('derives every role from the five foundations', () => {
    const resolved = resolveTheme(forestAdventure, 'dark')

    expect(resolved.colors.ground).toBe(forestAdventure.foundations.anchor)
    expect(resolved.colors.focus).toBe(forestAdventure.foundations.vitality)
    expect(resolved.colors.assurance).toBe(forestAdventure.foundations.serenity)
  })

  it('reads one palette both ways up rather than shipping it twice', () => {
    expect(resolveTheme(forestAdventure, 'dark').colors.ground).toBe('#131515')
    expect(resolveTheme(forestAdventure, 'light').colors.ground).toBe('#FFFAFB')
    expect(resolveTheme(forestAdventure, 'light').id).toBe(resolveTheme(forestAdventure, 'dark').id)
  })

  it('lets a scheme state a role the derivation would get wrong', () => {
    // Verdigris on snow is legible but thin for small text.
    expect(resolveTheme(forestAdventure, 'light').colors.focus).toBe('#217A6C')
    expect(resolveTheme(forestAdventure, 'dark').colors.focus).toBe('#339989')
  })

  it('gives a relationship a colour that is actually visible', () => {
    const dark = resolveTheme(forestAdventure, 'dark').colors

    // The old graph drew links in the border colour, which is the bug this
    // role exists to prevent: a line nobody can see is not a line.
    expect(contrast(dark.connection, dark.ground)).toBeGreaterThan(contrast(dark.edge, dark.ground))
  })

  it('keeps a warning warning, rather than blending it into the palette', () => {
    const { caution, alarm, focus } = resolveTheme(forestAdventure, 'dark').colors

    expect(caution).not.toBe(focus)
    expect(alarm).not.toBe(focus)
  })
})

describe('a theme owns more than its colours', () => {
  it('publishes a spacing scale built from one step', () => {
    const dense = themeVariables(
      resolveTheme({ ...forestAdventure, metrics: { spacing: 6 } }, 'dark'),
    )

    expect(dense['--xm-size-1']).toBe('6px')
    expect(dense['--xm-size-4']).toBe('24px')
  })

  it('publishes a type scale built from one base size and one ratio', () => {
    const large = themeVariables(
      resolveTheme({ ...forestAdventure, typography: { base: 16, scale: 1.25 } }, 'dark'),
    )

    expect(large['--xm-text-md']).toBe('16px')
    expect(large['--xm-text-lg']).toBe('20px')
  })

  it('derives every shadow from one elevation, so density stays consistent', () => {
    const flat = themeVariables(
      resolveTheme({ ...forestAdventure, metrics: { elevation: 8 } }, 'dark'),
    )

    expect(flat['--xm-shadow-md']).toContain('2px 8px')
    expect(flat['--xm-shadow-lg']).toContain('4px 16px')
  })

  it('falls back to the defaults for anything a theme does not state', () => {
    const variables = themeVariables(resolveTheme(forestAdventure, 'dark'))

    expect(variables['--xm-size-1']).toBe('4px')
    expect(variables['--xm-transition']).toBe('120ms ease')
  })
})

describe('a palette that cannot be read is a defect', () => {
  it('passes every shipped theme, both ways up', () => {
    const service = new ThemeService()

    for (const theme of themes) {
      expect({ theme: theme.id, failures: service.illegible(theme) }).toEqual({
        theme: theme.id,
        failures: [],
      })
    }
  })

  it('catches a palette whose text vanishes into its ground', () => {
    const service = new ThemeService()
    const unreadable = {
      ...forestAdventure,
      id: 'unreadable',
      foundations: { ...forestAdventure.foundations, clarity: '#151717' },
    }

    expect(service.illegible(unreadable).length).toBeGreaterThan(0)
  })
})

describe('choosing a theme', () => {
  it('follows the platform by default', () => {
    const service = new ThemeService()

    expect(service.resolve('system', true).scheme).toBe('dark')
    expect(service.resolve('system', false).scheme).toBe('light')
  })

  it('lets a preference pin a scheme without giving up the theme', () => {
    const service = new ThemeService()

    expect(service.resolve('forest-adventure:light', true).scheme).toBe('light')
    expect(service.resolve('forest-adventure:dark', false).scheme).toBe('dark')
  })

  it('follows the platform when the preference names only a theme', () => {
    expect(new ThemeService().resolve('forest-adventure', false).scheme).toBe('light')
  })

  it('falls back rather than failing on a theme that is gone', () => {
    expect(new ThemeService().resolve('deleted-theme').id).toBeTruthy()
  })

  it('lists what a settings screen will offer, names and all', () => {
    const catalogue = new ThemeService().catalogue()

    expect(catalogue.length).toBeGreaterThan(0)
    expect(catalogue[0]).toMatchObject({ name: 'Forest Adventure' })
    expect(catalogue[0]?.description).toContain('forest')
  })
})

describe('publishing a theme as custom properties', () => {
  it('publishes every role under its intent name', () => {
    const variables = themeVariables(resolveTheme(forestAdventure, 'dark'))

    expect(variables['--xm-role-focus']).toBe('#339989')
    expect(variables['--xm-role-on-focus']).toBeTruthy()
  })

  it('keeps the names existing components already read', () => {
    const variables = themeVariables(resolveTheme(forestAdventure, 'dark'))

    // Both vocabularies, so the theme owns the whole product today and the old
    // names can retire one component at a time.
    expect(variables['--xm-accent']).toBe(variables['--xm-role-focus'])
    expect(variables['--xm-bg']).toBe(variables['--xm-role-ground'])
    expect(variables['--xm-text']).toBe(variables['--xm-role-reading'])
  })

  it('publishes channels, so a component can build a translucent shade', () => {
    const variables = themeVariables(resolveTheme(forestAdventure, 'dark'))

    expect(variables['--xm-role-focus-rgb']).toBe('51 153 137')
  })
})

describe('mixing colours', () => {
  it('returns the ends unchanged', () => {
    expect(mix('#000000', '#ffffff', 0)).toBe('#000000')
    expect(mix('#000000', '#ffffff', 1)).toBe('#ffffff')
  })

  it('meets in the middle', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080')
  })

  it('tolerates a short form and a missing hash', () => {
    expect(mix('fff', '#000000', 0)).toBe('#ffffff')
  })
})
