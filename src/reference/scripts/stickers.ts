export interface Sticker {
  el: HTMLElement
  fx: number
  fy: number
  r: number
  z: number
  moved: boolean
  sticker: true
}

export function createSticker(pile: HTMLElement, place: (st: Sticker) => void) {
  // The button stays at the landing spot, so both it and the flying shuttle accept the next hit.
  const el = document.createElement('button')
  el.type = 'button'
  el.className = 'sticker'
  el.setAttribute('aria-label', 'Bounce the shuttlecock')
  const art = document.createElement('span')
  art.className = 'sticker-art'
  el.appendChild(art)
  pile.appendChild(el)
  const sticker: Sticker = { el, fx: 0, fy: 0, r: 0, z: 60, moved: false, sticker: true }

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
  let flight: Animation | undefined

  function stop() {
    flight?.cancel()
  }
  reduce.addEventListener('change', stop)

  function lift(transform = getComputedStyle(art).transform) {
    return transform === 'none' ? 0 : -new DOMMatrixReadOnly(transform).f
  }

  function bounce() {
    const start = getComputedStyle(art).transform
    const height = lift(start)
    const ceiling = Math.min(el.offsetWidth * 2.6, el.getBoundingClientRect().top - 16)
    if (!reduce.matches && height > 0 && ceiling <= Math.max(height, 20)) return
    stop()
    if (reduce.matches || ceiling < 20) {
      flight = art.animate([{ opacity: 0.45 }, { opacity: 1 }], 160)
      return
    }

    const peak = (height + ceiling) / 2
    const reboundHeight = peak * 0.18
    const settleHeight = reboundHeight * 0.18
    const gravity = 0.0032 // px/ms²
    const fallTime = (distance: number) => Math.sqrt((2 * distance) / gravity)
    const apex = fallTime(peak - height)
    const impact = apex + fallTime(peak)
    const rebound = fallTime(reboundHeight)
    const secondImpact = impact + 2 * rebound
    const settle = fallTime(settleHeight)
    const duration = secondImpact + 2 * settle

    // Quadratic easing follows the same gravity on either side of each apex.
    const rising = 'cubic-bezier(.33,.67,.67,1)'
    const falling = 'cubic-bezier(.33,0,.67,.33)'
    const frame = (time: number, lift: number, angle: number, easing: string) => ({
      transform: `translateY(${-lift}px) rotate(${angle}deg)`,
      offset: time / duration,
      easing,
    })
    flight = art.animate(
      [
        { transform: start, easing: rising },
        frame(apex, peak, -24, falling),
        frame(impact, 0, 105, rising),
        frame(impact + rebound, reboundHeight, 38, falling),
        frame(secondImpact, 0, 3, rising),
        frame(secondImpact + settle, settleHeight, -8, falling),
        { transform: 'none' },
      ],
      duration
    )
  }

  function fit(w: number, h: number, keep: boolean) {
    const width = Math.min(96, w * 0.2)
    el.style.width = `${width}px`
    if (!keep) stop()
    if (!keep || !sticker.moved) {
      // On narrow screens the line loops just inside the left margin.
      const mobile = window.matchMedia('(max-width: 819px)').matches
      const inset = mobile ? 32 : 12
      sticker.fx = Math.max(-width * 0.25, inset - pile.offsetLeft) / w
      sticker.fy = (h - width * (mobile ? 0.1 : 0.45)) / h
      sticker.moved = false
    }
    place(sticker)
  }

  return { sticker, fit, bounce, lift, stop }
}
