import { createTheme, defaultVariantColorsResolver, type CSSVariablesResolver, type MantineColorScheme } from '@mantine/core'

export const tapCanvasDesignTokens = {
  radius: {
    sharp: '0px',
    field: '6px',
    panel: '10px',
    modal: '14px',
    pill: '999px'
  },
  spacing: {
    1: '4px',
    2: '8px',
    3: '12px',
    4: '16px',
    5: '20px',
    6: '24px',
    8: '32px',
    10: '40px'
  },
  fontSize: {
    micro: '13px',
    caption: '14px',
    bodySm: '13px',
    body: '14px',
    title: '16px',
    h2: '20px',
    h1: '24px'
  },
  lineHeight: {
    micro: '16px',
    caption: '18px',
    bodySm: '18px',
    body: '20px',
    title: '22px',
    h2: '26px',
    h1: '30px'
  },
  shadow: {
    subtle: '0 10px 24px rgba(0, 0, 0, 0.18)',
    panel: '0 18px 40px rgba(0, 0, 0, 0.28)',
    modal: '0 28px 64px rgba(0, 0, 0, 0.4)'
  },
  dark: {
    appBg: '#0a0a0b',
    appBgStrong: '#050506',
    surface: '#0f0f11',
    surfaceRaised: '#151517',
    surfaceSubtle: '#19191c',
    surfaceInline: 'rgba(255, 255, 255, 0.035)',
    borderSubtle: 'rgba(212, 215, 220, 0.08)',
    borderStrong: 'rgba(212, 215, 220, 0.2)',
    textPrimary: '#eef0f4',
    textSecondary: '#a9afb9',
    textTertiary: '#7b828e',
    accentBlue: '#aa91d9',
    accentCyan: '#c2b0ed',
    success: '#76b99b',
    warning: '#d5ae6a',
    danger: '#db818d',
    info: '#adaab5'
  }
} as const

const sansSerifFontFamily = [
  'Inter',
  'ui-sans-serif',
  'system-ui',
  '-apple-system',
  'BlinkMacSystemFont',
  '"Segoe UI"',
  'sans-serif'
].join(', ')

const monospaceFontFamily = [
  'ui-monospace',
  '"SFMono-Regular"',
  'Menlo',
  'Monaco',
  'Consolas',
  'monospace'
].join(', ')

export const mingPurplePalette = [
  '#f4effb', '#e8def6', '#d6c8ed', '#c2b0ed', '#b798f6',
  '#ae8cf2', '#a987f0', '#9c77e1', '#66519f', '#3b305b',
] as const

// Keep placeholders readable without changing Mantine's neutral border/disabled ramp.
export const mingCssVariablesResolver: CSSVariablesResolver = () => ({
  variables: {},
  light: {},
  dark: { '--mantine-color-placeholder': 'var(--tc-color-text-placeholder, #aaa5b4)' },
})

export function buildTapCanvasTheme(colorScheme: MantineColorScheme) {
  const isDark = colorScheme === 'dark'

  return createTheme({
    focusRing: 'auto',
    cursorType: 'pointer',
    defaultRadius: 'xs',
    primaryColor: 'mingPurple',
    primaryShade: { light: 6, dark: 6 },
    variantColorResolver: input => {
      const colors = defaultVariantColorsResolver(input)
      if (input.variant !== 'filled' || ![undefined, 'mingPurple', 'blue', 'violet', 'grape'].includes(input.color)) return colors
      return { ...colors, background: 'var(--tc-color-brand)', hover: 'var(--tc-color-brand-hover)', color: 'var(--tc-color-on-brand)' }
    },
    // 暗色统一「科技灰」：覆盖 Mantine 默认偏蓝的 dark 调色板为中性灰（R≈G≈B），
    // 让 --mantine-color-body / 各暗色表面不再泛蓝。
    colors: {
      mingPurple: [...mingPurplePalette],
      blue: [...mingPurplePalette],
      violet: [...mingPurplePalette],
      grape: [...mingPurplePalette],
      dark: [
        '#c9cace',
        '#a8a9ad',
        '#909195',
        '#5b5c60',
        '#3a3b3e',
        '#2b2c2f',
        '#232427',
        '#1a1b1d',
        '#141517',
        '#0e0f11',
      ],
    },
    fontFamily: sansSerifFontFamily,
    fontFamilyMonospace: monospaceFontFamily,
    radius: {
      xs: tapCanvasDesignTokens.radius.field,
      sm: tapCanvasDesignTokens.radius.panel,
      md: tapCanvasDesignTokens.radius.modal,
      lg: tapCanvasDesignTokens.radius.modal,
      xl: tapCanvasDesignTokens.radius.modal
    },
    spacing: {
      xs: tapCanvasDesignTokens.spacing[2],
      sm: tapCanvasDesignTokens.spacing[3],
      md: tapCanvasDesignTokens.spacing[4],
      lg: tapCanvasDesignTokens.spacing[5],
      xl: tapCanvasDesignTokens.spacing[6]
    },
    fontSizes: {
      xs: tapCanvasDesignTokens.fontSize.micro,
      sm: tapCanvasDesignTokens.fontSize.caption,
      md: tapCanvasDesignTokens.fontSize.bodySm,
      lg: tapCanvasDesignTokens.fontSize.body,
      xl: tapCanvasDesignTokens.fontSize.title
    },
    lineHeights: {
      xs: tapCanvasDesignTokens.lineHeight.micro,
      sm: tapCanvasDesignTokens.lineHeight.caption,
      md: tapCanvasDesignTokens.lineHeight.bodySm,
      lg: tapCanvasDesignTokens.lineHeight.body,
      xl: tapCanvasDesignTokens.lineHeight.title
    },
    headings: {
      fontFamily: sansSerifFontFamily,
      fontWeight: '700',
      textWrap: 'balance',
      sizes: {
        h1: {
          fontSize: tapCanvasDesignTokens.fontSize.h1,
          lineHeight: tapCanvasDesignTokens.lineHeight.h1
        },
        h2: {
          fontSize: tapCanvasDesignTokens.fontSize.h2,
          lineHeight: tapCanvasDesignTokens.lineHeight.h2,
          fontWeight: '650'
        },
        h3: {
          fontSize: tapCanvasDesignTokens.fontSize.title,
          lineHeight: tapCanvasDesignTokens.lineHeight.title,
          fontWeight: '650'
        },
        h4: {
          fontSize: tapCanvasDesignTokens.fontSize.body,
          lineHeight: tapCanvasDesignTokens.lineHeight.body,
          fontWeight: '650'
        },
        h5: {
          fontSize: tapCanvasDesignTokens.fontSize.bodySm,
          lineHeight: tapCanvasDesignTokens.lineHeight.bodySm,
          fontWeight: '600'
        },
        h6: {
          fontSize: tapCanvasDesignTokens.fontSize.caption,
          lineHeight: tapCanvasDesignTokens.lineHeight.caption,
          fontWeight: '600'
        }
      }
    },
    shadows: {
      xs: tapCanvasDesignTokens.shadow.subtle,
      sm: tapCanvasDesignTokens.shadow.subtle,
      md: tapCanvasDesignTokens.shadow.panel,
      lg: tapCanvasDesignTokens.shadow.modal,
      xl: tapCanvasDesignTokens.shadow.modal
    },
    other: {
      design: tapCanvasDesignTokens
    },
    components: {
      Button: {
        defaultProps: {
          radius: 'xs',
          size: 'sm'
        },
        styles: {
          root: {
            fontWeight: 600,
            letterSpacing: '0.01em'
          }
        }
      },
      ActionIcon: {
        defaultProps: {
          radius: 'xs',
          size: 'md',
          variant: 'subtle'
        }
      },
      TextInput: {
        defaultProps: {
          radius: 'xs',
          size: 'sm'
        }
      },
      PasswordInput: {
        defaultProps: {
          radius: 'xs',
          size: 'sm'
        }
      },
      NumberInput: {
        defaultProps: {
          radius: 'xs',
          size: 'sm'
        }
      },
      Textarea: {
        defaultProps: {
          radius: 'xs',
          size: 'sm',
          autosize: true,
          minRows: 3
        }
      },
      Select: {
        defaultProps: {
          radius: 'xs',
          size: 'sm'
        }
      },
      MultiSelect: {
        defaultProps: {
          radius: 'xs',
          size: 'sm'
        }
      },
      Card: {
        defaultProps: {
          radius: 'sm',
          padding: 'md'
        },
        styles: {
          root: isDark ? {
            backgroundColor: tapCanvasDesignTokens.dark.surface,
            borderColor: tapCanvasDesignTokens.dark.borderSubtle,
            boxShadow: tapCanvasDesignTokens.shadow.panel,
          } : undefined
        }
      },
      Paper: {
        defaultProps: {
          radius: 'sm'
        },
        styles: {
          root: isDark ? {
            backgroundColor: tapCanvasDesignTokens.dark.surface,
            borderColor: tapCanvasDesignTokens.dark.borderSubtle,
          } : undefined
        }
      },
      Modal: {
        defaultProps: {
          radius: 'md',
          shadow: 'lg',
          zIndex: 500,
        },
        styles: {
          content: isDark ? {
            backgroundColor: tapCanvasDesignTokens.dark.surface,
            border: `1px solid ${tapCanvasDesignTokens.dark.borderSubtle}`,
          } : undefined,
          header: isDark ? {
            backgroundColor: tapCanvasDesignTokens.dark.surface,
          } : undefined
        }
      },
      Drawer: {
        defaultProps: {
          radius: 'sm',
          shadow: 'lg',
          zIndex: 500,
        }
      },
      Menu: {
        defaultProps: {
          radius: 'sm',
          shadow: 'md',
          // 浮层必须压过 Modal/Drawer（本主题把两者 zIndex 提到 500，Mantine Menu 默认才 300）：
          // 否则任何弹窗/抽屉里的 … 菜单都会"打开但被盖住"——看不见也点不到（2026-07-11 全部项目抽屉实测）。
          zIndex: 600,
        }
      },
      Popover: {
        defaultProps: {
          radius: 'sm',
          shadow: 'md',
          // 同 Menu：浮层须压过 zIndex=500 的 Modal/Drawer（Select/Combobox/HoverCard 同源受益）。
          zIndex: 600,
        },
        styles: {
          dropdown: isDark ? {
            backgroundColor: tapCanvasDesignTokens.dark.surfaceRaised,
            borderColor: tapCanvasDesignTokens.dark.borderSubtle,
          } : undefined
        }
      },
      Tabs: {
        defaultProps: {
          radius: 'sm'
        }
      },
      Badge: {
        defaultProps: {
          radius: 999
        },
        styles: {
          root: {
            fontWeight: 600,
            letterSpacing: '0.02em'
          }
        }
      },
      Tooltip: {
        defaultProps: {
          openDelay: 140,
          // 同 Menu/Popover：Mantine Tooltip 默认 400，会被 zIndex=500 的 Modal/Drawer 盖住。
          zIndex: 600,
        },
        styles: {
          tooltip: isDark ? {
            backgroundColor: tapCanvasDesignTokens.dark.surfaceRaised,
            border: `1px solid ${tapCanvasDesignTokens.dark.borderSubtle}`,
            color: tapCanvasDesignTokens.dark.textPrimary,
          } : undefined
        }
      }
    }
  })
}
