const root = document.documentElement
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

if (root.hasAttribute('data-enter')) {
  const pending = document.querySelectorAll<HTMLElement>('h1, h2:not(dialog *), [data-reveal], .feed .prose p')
  const showing = new Set<HTMLElement>()
  let last = scrollY, fastUntil = 0

  function finish(el: HTMLElement) {
    el.classList.remove('waiting', 'appearing')
    showing.delete(el)
    observer.unobserve(el)
  }

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const el = entry.target as HTMLElement
      if (!entry.isIntersecting) {
        if (showing.has(el)) finish(el)
        continue
      }
      if (performance.now() < fastUntil) {
        finish(el)
        continue
      }
      el.classList.replace('waiting', 'appearing')
      showing.add(el)
      // All delays are bounded, even on long headings.
      setTimeout(() => finish(el), 1200)
    }
  })
  for (const el of pending) {
    el.classList.add('waiting')
    observer.observe(el)
  }
  delete root.dataset.enter

  window.addEventListener('scroll', () => {
    if (Math.abs(scrollY - last) > innerHeight * 0.055) {
      fastUntil = performance.now() + 120
      showing.forEach(finish)
    }
    last = scrollY
  }, { passive: true })
  document.addEventListener('focusin', event => {
    const el = (event.target as Element).closest<HTMLElement>('.waiting, .appearing')
    if (el) finish(el)
  })
  const complete = () => {
    observer.disconnect()
    pending.forEach(finish)
  }
  reduced.addEventListener('change', complete, { once: true })
  window.addEventListener('pagehide', complete, { once: true })
}

export {}
