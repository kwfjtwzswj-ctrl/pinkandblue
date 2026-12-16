export interface Theme { bg: string; fg: string }

export const PRESETS: { name: string; theme: Theme }[] = [
  { name: 'Classic', theme: { bg: '#FFFFFF', fg: '#18181B' } },
  { name: 'Dark', theme: { bg: '#18181B', fg: '#F4F4F5' } },
  { name: 'Cream', theme: { bg: '#FBF6EE', fg: '#3B2F2A' } },
  { name: 'Blush', theme: { bg: '#FFF1F5', fg: '#4A1D2F' } },
  { name: 'Sky', theme: { bg: '#EEF4FF', fg: '#172554' } },
  { name: 'Mint', theme: { bg: '#EEFBF4', fg: '#14352A' } },
]
export const DEFAULT_THEME = PRESETS[0].theme

const KEY = 'pinkandblue-theme'
const HEX = /^#[0-9a-f]{6}$/i

/** The theme saved on this device, or the default one. */
export function loadTheme(): Theme {
  try {
    const t = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (t && HEX.test(t.bg) && HEX.test(t.fg)) return { bg: t.bg, fg: t.fg }
  } catch { /* ignore a bad value */ }
  return DEFAULT_THEME
}

const CUSTOM_KEY = 'pinkandblue-custom-theme'

/** The one custom theme saved on this device, if any. */
export function loadCustomTheme(): Theme | null {
  try {
    const t = JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? 'null')
    if (t && HEX.test(t.bg) && HEX.test(t.fg)) return { bg: t.bg, fg: t.fg }
  } catch { /* ignore a bad value */ }
  return null
}

/** Save the custom theme, replacing any earlier one, or pass null to delete it. */
export function saveCustomTheme(t: Theme | null) {
  try {
    if (t) localStorage.setItem(CUSTOM_KEY, JSON.stringify(t))
    else localStorage.removeItem(CUSTOM_KEY)
  } catch { /* storage full */ }
}

export function saveTheme(t: Theme) {
  try { localStorage.setItem(KEY, JSON.stringify(t)) } catch { /* storage full */ }
  applyTheme(t)
}

/** Point the CSS colour variables at this theme. Everything else is derived from them in index.css. */
export function applyTheme(t: Theme) {
  const root = document.documentElement.style
  root.setProperty('--bg', t.bg)
  root.setProperty('--ink', t.fg)
  root.setProperty('color-scheme', luminance(t.bg) < 0.4 ? 'dark' : 'light')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.bg)
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio between two hex colours (1 to 21). */
export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

export const sameTheme = (a: Theme, b: Theme) => a.bg.toLowerCase() === b.bg.toLowerCase() && a.fg.toLowerCase() === b.fg.toLowerCase()
