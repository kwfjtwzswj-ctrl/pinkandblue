// Netlify injects a "Powered by Netlify" badge on free-plan projects. It lives in
// its own iframe, pinned to the bottom-right corner, on top of our page. Our CSS
// can't reach inside it, so instead we watch for it and lift the add-task bar
// (and the status toast) above it by setting --badge-clearance on <html>.
//
// The badge isn't documented beyond "bottom-right iframe", so this looks for
// anything the app didn't create (an iframe, or an element added straight to
// <body>, which covers a wrapper or shadow-DOM host) that sits in the
// bottom-right of the viewport. If the badge is hidden, removed or never
// injected, the clearance goes back to 0.

const MAX_BADGE_HEIGHT = 120 // taller means its pop-up card is open: keep the last value

export function watchBadgeClearance() {
  const root = document.documentElement
  let current = -1
  const watched = new WeakSet<Element>()
  const resize = new ResizeObserver(update)

  function candidates(): Element[] {
    const foreign = [...document.body.children].filter(el => el.id !== 'root' && !['SCRIPT', 'STYLE', 'LINK', 'NOSCRIPT'].includes(el.tagName))
    const frames = [...document.querySelectorAll('iframe')].filter(f => !f.closest('#root'))
    return [...new Set([...foreign, ...frames])]
  }

  function measure(): number | null {
    let clearance = 0
    for (const el of candidates()) {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue
      const style = getComputedStyle(el)
      if (style.display === 'none' || style.visibility === 'hidden') continue
      // Only care about frames that reach the bottom of the screen on the right.
      const fromBottom = window.innerHeight - r.top
      const touchesBottom = window.innerHeight - r.bottom < 40
      const onRight = r.right > window.innerWidth / 2
      if (!touchesBottom || !onRight || fromBottom <= 0) continue
      if (fromBottom > MAX_BADGE_HEIGHT) return null
      clearance = Math.max(clearance, fromBottom)
    }
    return Math.ceil(clearance)
  }

  function update() {
    const next = measure()
    if (next === null || next === current) return
    current = next
    root.style.setProperty('--badge-clearance', `${next}px`)
  }

  function track() {
    for (const el of candidates()) {
      if (!watched.has(el)) { watched.add(el); resize.observe(el) }
    }
    update()
  }

  new MutationObserver(track).observe(document.body, { childList: true, subtree: true })
  window.addEventListener('resize', update)
  track()
}
