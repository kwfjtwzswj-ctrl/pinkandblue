import type { Colour } from './types'

export interface Theme { bg: string; fg: string }

export const PRESETS: { name: string; theme: Theme }[] = [
  { name: 'Blue', theme: { bg: '#FFFFFF', fg: '#1E5BD8' } },
  { name: 'Pink', theme: { bg: '#FFFFFF', fg: '#C2255C' } },
  { name: 'Black', theme: { bg: '#000000', fg: '#FFFFFF' } },
  { name: 'Royal', theme: { bg: '#1741B0', fg: '#FFFFFF' } },
  { name: 'Hot pink', theme: { bg: '#B80F5A', fg: '#FFFFFF' } },
  { name: 'Sunshine', theme: { bg: '#FFD60A', fg: '#111111' } },
  { name: 'Emerald', theme: { bg: '#04603F', fg: '#FFFFFF' } },
  { name: 'Purple', theme: { bg: '#5B1FA6', fg: '#FFFFFF' } },
  { name: 'Midnight', theme: { bg: '#0B1437', fg: '#FFD60A' } },
]
/** The pastel themes these replaced. Anyone still on one gets the default for their colour. */
const RETIRED: Theme[] = [
  { bg: '#FFFFFF', fg: '#18181B' }, { bg: '#18181B', fg: '#F4F4F5' }, { bg: '#FBF6EE', fg: '#3B2F2A' },
  { bg: '#FFF1F5', fg: '#4A1D2F' }, { bg: '#EEF4FF', fg: '#172554' }, { bg: '#EEFBF4', fg: '#14352A' },
]

/** White with this person's own colour for the text, or near-black before we know their colour. */
export function defaultTheme(colour: Colour | undefined): Theme {
  if (!colour) return { bg: '#FFFFFF', fg: '#18181B' }
  return PRESETS[colour === 'blue' ? 0 : 1].theme
}

const KEY = 'pinkandblue-theme'
const HEX = /^#[0-9a-f]{6}$/i

/** The theme picked on this device, or null if this person hasn't picked one. */
function savedTheme(): Theme | null {
  try {
    const t = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (t && HEX.test(t.bg) && HEX.test(t.fg) && !RETIRED.some(r => sameTheme(r, t))) return { bg: t.bg, fg: t.fg }
  } catch { /* ignore a bad value */ }
  return null
}

/** The theme to show: the one picked on this device, or the default for this person's colour. */
export const loadTheme = (colour: Colour | undefined): Theme => savedTheme() ?? defaultTheme(colour)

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

/** Pick a theme. Picking your own default just clears the choice, so it follows your colour if that changes. */
export function saveTheme(t: Theme, colour: Colour | undefined) {
  try {
    if (sameTheme(t, defaultTheme(colour))) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, JSON.stringify(t))
  } catch { /* storage full */ }
  applyTheme(t)
}

/** Point the CSS colour variables at this theme. Everything else is derived from them in index.css. */
export function applyTheme(t: Theme) {
  const root = document.documentElement.style
  const set = (name: string, value: string) => root.setProperty(name, value)
  set('--bg', t.bg)
  set('--ink', t.fg)
  // Softer text: as faint as it can go while staying readable on this background.
  set('--ink2', soften(t, 0.82, 4.5))
  set('--muted', soften(t, 0.62, 4.5))
  set('--faint', soften(t, 0.42, 2.6))
  // Pink, blue and red keep their meaning on every background, in the first shade that can be read on it.
  for (const [name, shades] of Object.entries(SHADES)) {
    const c = readable(shades, t.bg, name === 'late' ? 3 : 4.5)
    set(`--${name}`, c)
    set(`--on-${name}`, readable(['#FFFFFF', '#111111'], c, 3))
  }
  set('color-scheme', luminance(t.bg) < 0.4 ? 'dark' : 'light')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.bg)
}

const SHADES = {
  pink: ['#C2255C', '#FF6FA8', '#FFB3D1', '#9D174D', '#7A0F3A'],
  blue: ['#1E5BD8', '#6FA8FF', '#A9CBFF', '#1E40AF', '#1E3A8A'],
  red: ['#B42318', '#E03131', '#FF8A80', '#FFC2BC', '#8F1A11'],
  /** Overdue borders and labels: big and bold, so they can be brighter. */
  late: ['#E03131', '#FF8A80', '#FFC2BC', '#B42318'],
}
/** The first shade that reaches this contrast against `bg`, or the best there is. */
function readable(shades: string[], bg: string, ratio: number) {
  return shades.find(c => contrast(c, bg) >= ratio) ?? shades.reduce((a, b) => (contrast(b, bg) > contrast(a, bg) ? b : a))
}
/** Mix the text colour into the background, starting at `share` and adding more until it reaches `ratio`. */
function soften({ bg, fg }: Theme, share: number, ratio: number) {
  const mix = (k: number) => '#' + [1, 3, 5].map(i =>
    Math.round(parseInt(fg.slice(i, i + 2), 16) * k + parseInt(bg.slice(i, i + 2), 16) * (1 - k)).toString(16).padStart(2, '0')).join('')
  let k = share
  while (k < 1 && contrast(mix(k), bg) < ratio) k += 0.02
  return mix(Math.min(k, 1))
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
