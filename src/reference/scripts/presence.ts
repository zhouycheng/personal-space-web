const chat = document.querySelector<HTMLElement>('#a-me')!
const shape = chat.querySelector<HTMLElement>('.hi-shape')!
const title = chat.querySelector<HTMLElement>('#hi-title')!
const status = chat.querySelector<HTMLElement>('#hi-status')!
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let first = true
let inView = false
let connection: EventSource | null = null
let latestMessage = ''
let rendering = false

async function show(message: string) {
  if (!first && status.textContent === message) return
  if (reduced.matches || !inView || document.hidden) {
    status.textContent = message
    first = false
    return
  }

  if (status.textContent)
    await status.animate(
      { opacity: [1, 0], translate: ['0 0', '0 -5px'] },
      { duration: 135, easing: 'ease-in' }
    ).finished.catch(() => {})

  // Move the lettering separately so only the bubble stretches.
  const before = shape.getBoundingClientRect()
  status.textContent = message
  const after = shape.getBoundingClientRect()
  const glide = { duration: 360, easing: 'cubic-bezier(.2,.85,.25,1)' }
  chat.animate({ translate: [`${before.left - after.left}px 0`, '0 0'] }, glide)
  title.animate({ translate: [`0 ${before.top - after.top}px`, '0 0'] }, glide)
  const start = first && !message
    ? 'scale(.88,.82)'
    : `scale(${before.width / after.width},${before.height / after.height})`
  shape.animate([
    { transform: start, easing: 'ease-out' },
    { transform: 'scale(1.065,.95)', offset: 0.34, easing: 'ease-in-out' },
    { transform: 'scale(.975,1.04)', offset: 0.6, easing: 'ease-in-out' },
    { transform: 'scale(1.01,.99)', offset: 0.82, easing: 'ease-in-out' },
    { transform: 'scale(1)' },
  ], 540)
  if (message) {
    status.animate(
      { opacity: [0, 1], translate: ['0 6px', '0 0'] },
      { ...glide, delay: 120, duration: 230, fill: 'backwards' }
    )
  }
  first = false
}

async function renderStatus() {
  rendering = true
  try {
    let message
    do {
      message = latestMessage
      await show(message)
    } while (message !== latestMessage)
  } finally {
    rendering = false
  }
}

function update(message: string) {
  latestMessage = message
  if (!rendering) void renderStatus()
}

function sync() {
  if (!inView || document.hidden) {
    connection?.close()
    connection = null
    update('')
    return
  }
  if (connection) return

  const active = new EventSource('/api/presence')
  connection = active
  active.onmessage = event => {
    if (connection !== active) return
    try {
      const app: unknown = JSON.parse(event.data)?.app
      update(typeof app === 'string' && app.trim() ? `I’m using ${app}.` : '')
    } catch {
      update('')
    }
  }
  active.onerror = () => {
    if (connection === active) update('')
  }
}

new IntersectionObserver(([entry]) => {
  inView = entry.isIntersecting
  sync()
}).observe(chat)
document.addEventListener('visibilitychange', sync)

export {}
