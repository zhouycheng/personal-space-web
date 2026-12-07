export {}

const title = document.querySelector<HTMLElement>('#a-lead')!
const origin = title.querySelector('.bird-origin')!
const bird = title.querySelector<SVGGElement>('.bird-body')!
const profile = bird.querySelector<SVGGElement>('.bird-profile')!
const beakDot = bird.querySelector<SVGCircleElement>('.bird-dot')!
const name = title.querySelector<HTMLElement>('.hello-name')!
const stop = title.querySelector<HTMLElement>('.full-stop')!
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

// Coordinates are in hundredths of an em. H has two rounded stems and R has a flat top.
const ledges = [
  { letter: 'H', left: 12, right: 17.4 },
  { letter: 'H', left: 56.7, right: 62.1 },
  { letter: 'R', left: 15, right: 23 },
  { letter: 'R', left: 29, right: 37 },
] as const
type Perch = { ledge: typeof ledges[number], x: number }
type Point = { x: number, y: number }
const home: Perch = { ledge: ledges[1], x: 59.4 }
const between = (min: number, max: number) => min + Math.random() * (max - min)

function localX(clientX: number) {
  return (clientX - origin.getBoundingClientRect().left) * 100 / parseFloat(getComputedStyle(title).fontSize)
}

function fits(ledge: Perch['ledge']) {
  // The left stem needs room for the tail or a left-facing beak carrying the dot.
  return ledge !== ledges[0] || ledge.left - 84 >= localX(0)
}

function pickPerch(previous?: Perch): Perch {
  const options = ledges.filter(ledge => ledge !== previous?.ledge && fits(ledge))
  const ledge = options[Math.floor(Math.random() * options.length)]
  return { ledge, x: between(ledge.left, ledge.right) }
}

let perch = reduced.matches ? home : pickPerch()
let facing = 1
let carrying = false
let timer: number
const players: Animation[] = []

function position({ ledge, x }: Perch): Point {
  return ledge.letter === 'H' ? { x, y: -71.7 } : { x: localX(name.getBoundingClientRect().left) + x, y: -71 }
}

function place() {
  if (!fits(perch.ledge)) perch = home
  const { x, y } = position(perch)
  bird.setAttribute('transform', `translate(${x} ${y})`)
  profile.setAttribute('transform', `scale(${facing} 1)`)
  beakDot.style.opacity = carrying ? '1' : '0'
  stop.style.opacity = carrying ? '0' : '1'
}

function play(part: Element, frames: Keyframe[], duration: number) {
  const animation = part.animate(frames, { duration, fill: 'forwards' })
  players.push(animation)
  return animation
}

function rest() {
  window.clearTimeout(timer)
  for (const player of players) {
    player.onfinish = null
    player.cancel()
  }
  players.length = 0
  const moving = !reduced.matches && typeof bird.animate === 'function'
  if (!moving) {
    perch = home
    facing = 1
    carrying = false
  }
  place()
  if (moving && !document.hidden) timer = window.setTimeout(act, between(12_000, 28_000))
}

function act() {
  const roll = Math.random()
  if (!carrying && roll < 0.25) {
    play(bird.querySelector('.bird-eye')!, [1, 0.08, 1].map(y => ({ transform: `scaleY(${y})` })), 180).onfinish = rest
  } else if (!carrying && roll < 0.5) {
    const upright = `scaleX(${facing})`
    const tilt = `${upright} rotate(${between(-11, -6)}deg)`
    play(profile, [upright, tilt, tilt, upright].map(transform => ({ transform, easing: 'ease-in-out' })), 760).onfinish = rest
  } else {
    fly(carrying || roll >= 0.89)
  }
}

function fly(visitDot: boolean) {
  const landing = pickPerch(perch)
  const from = position(perch), to = position(landing)
  const dot = stop.getBoundingClientRect()
  // At a 90° dive the dot in the beak is (67, 75) from the bird's origin.
  const peck = { x: localX(dot.left + dot.width / 2) + 0.5 - 67, y: -7.65 - 75 }
  const route = visitDot ? [from, peck, to] : [from, to]
  let nextStart = 180
  const flights = route.slice(1).map((target, i) => {
    const source = route[i], distance = Math.abs(target.x - source.x)
    const airTime = Math.min(1450, 380 + distance * 2.1)
    const flight = { source, target, start: nextStart, airTime, end: nextStart + airTime, lift: Math.min(74, 16 + distance * 0.17) }
    nextStart = flight.end + 140
    return flight
  })
  const first = flights[0], last = flights[flights.length - 1]
  const duration = last.end + 240
  const body: Keyframe[] = [], wing: Keyframe[] = [], turns: Keyframe[] = []
  const smooth = (n: number) => {
    const t = Math.min(1, Math.max(0, n))
    return t * t * (3 - 2 * t)
  }
  const pose = (ms: number, x: number, y: number, pitch = 0, height = 1) => body.push({
    offset: ms / duration, transform: `translate(${x}px, ${y}px) rotate(${pitch}deg) scaleY(${height})`,
  })

  pose(0, from.x, from.y)
  pose(first.start - 65, from.x, from.y, 0, 0.92)
  let direction = facing
  for (const { source, target, start, end, airTime, lift } of flights) {
    const heading = target.x < source.x ? -1 : 1
    if (heading !== direction) {
      const turnStart = source === peck ? start + airTime * 0.32 : 0
      turns.push(
        { offset: turnStart / duration, transform: `scaleX(${direction})` },
        { offset: (turnStart + 125) / duration, transform: `scaleX(${heading})` },
      )
      direction = heading
    }
    const beats = Math.max(1, Math.round(airTime / 310)), steps = beats * 12
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, ms = start + (end - start) * t
      const arc = 4 * t * (1 - t)
      const x = source.x + (target.x - source.x) * smooth(t)
      const y = source.y + (target.y - source.y) * t - lift * arc
      const dive = target === peck ? smooth((t - 0.38) / 0.62) : source === peck ? 1 - smooth(t / 0.32) : 0
      pose(ms, x, y, 90 * dive - heading * 10 * Math.sin(2 * Math.PI * t) * (1 - dive))
      const flap = (26 - 53 * Math.cos(2 * Math.PI * beats * t)) * Math.min(1, arc * 3)
      wing.push({ offset: ms / duration, transform: `rotate(${flap}deg) scale(${1 + arc * 0.2})` })
    }
  }
  pose(last.end + 85, to.x, to.y, 0, 0.92)
  pose(duration, to.x, to.y)
  if (turns.length) {
    turns.push({ offset: 1, transform: `scaleX(${direction})` })
    play(profile, turns, duration)
  }
  play(bird.querySelector('.bird-wing')!, wing, duration)
  for (const [part, sign] of [['.bird-back-foot', 1], ['.bird-front-foot', -1]] as const) {
    const open = `translateX(${-6 * sign}px) rotate(${30 * sign}deg)`
    play(bird.querySelector(part)!, [
      { offset: first.start / duration, transform: 'none', easing: 'ease-in-out' },
      { offset: (first.start + Math.min(200, first.airTime / 4)) / duration, transform: open },
      { offset: (last.end - Math.min(200, last.airTime / 4)) / duration, transform: open, easing: 'ease-in-out' },
      { offset: last.end / duration, transform: 'none' },
    ], duration)
  }
  if (visitDot) {
    const contact = (first.end + 70) / duration
    for (const [part, initial] of [[stop, Number(!carrying)], [beakDot, Number(carrying)]] as const) {
      play(part, [
        { offset: 0, opacity: initial, easing: 'steps(1, end)' },
        { offset: contact, opacity: 1 - initial },
        { offset: 1, opacity: 1 - initial },
      ], duration)
    }
  }
  play(bird, body, duration).onfinish = () => {
    perch = landing
    facing = direction
    if (visitDot) carrying = !carrying
    rest()
  }
}

place()
document.fonts.ready.then(() => {
  reduced.addEventListener('change', rest)
  document.addEventListener('visibilitychange', rest)
  if ('ResizeObserver' in window) new ResizeObserver(place).observe(title)
  rest()
})
