export type Pt = [number, number]
export type Seg = [Pt, Pt, Pt, Pt]
type Ctrl = { lift: Pt } | { w: number }
export type Item = Seg | Ctrl

type Run = { w: number; d: string; a: number; b: number; at: Pt }

const num = /-?\d*\.?\d+(?:e-?\d+)?/gi
export const parse = (d: string): Seg[] => {
  const n = d.match(num)!.map(Number)
  const segs: Seg[] = []
  let p: Pt = [n[0], n[1]]
  for (let i = 2; i + 5 < n.length; i += 6) {
    const s: Seg = [p, [n[i], n[i + 1]], [n[i + 2], n[i + 3]], [n[i + 4], n[i + 5]]]
    segs.push(s)
    p = s[3]
  }
  return segs
}
export const bez = (s: Seg, t: number): Pt => {
  const u = 1 - t,
    a = u * u * u,
    b = 3 * u * u * t,
    c = 3 * u * t * t,
    d = t * t * t
  return [
    a * s[0][0] + b * s[1][0] + c * s[2][0] + d * s[3][0],
    a * s[0][1] + b * s[1][1] + c * s[2][1] + d * s[3][1],
  ]
}

export const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]]
export const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]]
export const mul = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k]
export const len = (a: Pt) => Math.hypot(a[0], a[1])
export const unit = (a: Pt): Pt => {
  const l = len(a) || 1
  return [a[0] / l, a[1] / l]
}
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

export class Pen {
  segs: Item[] = []
  p: Pt = [0, 0]
  t: Pt = [0, 1]
  intro?: number
  loop?: [Seg, Seg]
  start(p: Pt, t: Pt) {
    this.p = p
    this.t = unit(t)
    this.segs.push({ lift: p })
    return this
  }
  go(pts: Pt[], endT?: Pt) {
    const P = [this.p, ...pts],
      n = P.length - 1
    if (n < 1) return this
    const h: number[] = []
    for (let i = 0; i < n; i++) h[i] = Math.max(len(sub(P[i + 1], P[i])), 0.01)
    const m: Pt[] = [this.t]
    for (let i = 1; i < n; i++) {
      const a = mul(sub(P[i], P[i - 1]), h[i] / h[i - 1])
      const b = mul(sub(P[i + 1], P[i]), h[i - 1] / h[i])
      m[i] = unit(add(a, b))
    }
    m[n] = endT ? unit(endT) : unit(sub(P[n], P[n - 1]))
    for (let i = 0; i < n; i++) {
      const k = h[i] / 3
      this.segs.push([
        P[i],
        add(P[i], mul(m[i], k)),
        sub(P[i + 1], mul(m[i + 1], k)),
        P[i + 1],
      ])
    }
    this.p = P[n]
    this.t = m[n]
    return this
  }
  /* run into an exact stroke and draw it */
  stroke(segs: Seg[], via: Pt[] = []) {
    const s0 = segs[0]
    let t0 = sub(s0[1], s0[0])
    if (len(t0) < 0.01) t0 = sub(s0[2], s0[0])
    this.go([...via, s0[0]], t0)
    this.mark(segs)
    return this
  }
  /* change the pen's weight (1 = the normal line) */
  weight(w: number) {
    this.segs.push({ w })
    return this
  }
  /* lift the pen and draw a stroke somewhere else */
  lift(segs: Seg[]) {
    this.segs.push({ lift: segs[0][0] })
    this.mark(segs)
    return this
  }
  mark(segs: Seg[]) {
    this.segs.push(...segs)
    const e = segs[segs.length - 1]
    this.p = e[3]
    let t1 = sub(e[3], e[2])
    if (len(t1) < 0.01) t1 = sub(e[3], e[1])
    this.t = unit(t1)
  }
}

export function compileLine(pen: Pen, mainW: number, inset = 0) {
  const f = (v: number) => Math.round(v * 10) / 10
  /* every unbroken stroke gets its own <path> (browsers restart dashes at each subpath) */
  const runs: Run[] = []
  let weight = 1,
    run: Run | null = null
  const X: number[] = [],
    Y: number[] = [],
    S: number[] = [],
    M: number[] = []
  let introEnd = 0, loopStart = 0, loopEnd = 0
  const startRun = (p: Pt) => {
    const r: Run = {
      w: weight * mainW,
      d: `M${f(p[0])} ${f(p[1])}`,
      a: S.length ? S[S.length - 1] : 0,
      b: 0,
      at: p,
    }
    runs.push(r)
    return r
  }
  pen.segs.forEach((s, n) => {
    if (n === pen.intro) introEnd = S.length - 1
    if ('w' in s) {
      if (s.w !== weight) {
        weight = s.w
        run = null
      }
      return
    }
    if ('lift' in s) {
      // A lifted pen still travels. Its distance advances the tip without adding ink.
      const [x, y] = s.lift
      const j = X.length - 1
      const distance = j < 0 ? 0 : Math.hypot(x - X[j], y - Y[j])
      S.push(j < 0 ? 0 : S[j] + distance)
      X.push(x)
      Y.push(y)
      M.push(Math.max(M.length ? M[M.length - 1] : y, y))
      run = null
      return
    }
    if (
      !run ||
      Math.abs(run.at[0] - s[0][0]) > 0.05 ||
      Math.abs(run.at[1] - s[0][1]) > 0.05
    )
      run = startRun(s[0])
    run.d += `C${f(s[1][0])} ${f(s[1][1])} ${f(s[2][0])} ${f(s[2][1])} ${f(s[3][0])} ${f(s[3][1])}`
    run.at = s[3]
    if (s === pen.loop?.[0]) loopStart = S.length - 1
    const rough = len(sub(s[1], s[0])) + len(sub(s[2], s[1])) + len(sub(s[3], s[2]))
    const steps = clamp(Math.ceil(rough / 5), 3, 200)
    for (let i = 1; i <= steps; i++) {
      const p = bez(s, i / steps),
        j = X.length
      X.push(p[0])
      Y.push(p[1])
      S.push(S[j - 1] + Math.hypot(p[0] - X[j - 1], p[1] - Y[j - 1]))
      M.push(Math.max(M[j - 1], p[1]))
    }
    if (s === pen.loop?.[1]) loopEnd = S.length - 1
    run.b = S[S.length - 1]
  })
  const introLen = S[introEnd] ?? 0
  const total = S[S.length - 1]

  // Spread horizontal strokes and loops over nearby scroll positions, anchored at both ends.
  const end = S.length - 1
  const rise = Math.min(1 / 6, (M[end] - M[introEnd]) / (total - introLen))
  if (rise > 0) {
    for (let i = introEnd + 1; i < end; i++) {
      M[i] = Math.max(Y[i], M[i - 1] + (S[i] - S[i - 1]) * rise)
    }
    let low = M[end]
    for (let i = end - 1; i > introEnd; i--) {
      low = Math.min(Y[i], low - (S[i + 1] - S[i]) * rise)
      M[i] = clamp((M[i] + low) / 2, M[introEnd] + (S[i] - introLen) * rise, M[end] - (total - S[i]) * rise)
    }
  }

  // Track the viewport bottom. Leave space below the nib until the final bow uses it up.
  if (inset > 0) {
    const bottom = M[end]
    let visible = M[introEnd]
    for (let i = introEnd + 1; i <= end; i++) {
      visible = Math.max(Y[i] + 12, visible + (S[i] - S[i - 1]) / 18)
      M[i] = Math.max(visible, Math.min(M[i] + inset, bottom - (total - S[i]) / 10))
    }
  }

  // A single scroll threshold lets the pen finish both turns even if scrolling stops.
  if (loopEnd) {
    const bottom = Math.max(...Y.slice(loopStart, loopEnd + 1))
    M.fill(clamp(bottom + 12, M[loopStart], M[loopEnd]), loopStart, loopEnd + 1)
  }

  function lengthAt(y: number) {
    if (y >= M[M.length - 1]) return total
    let lo = 0,
      hi = M.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (M[mid] <= y) lo = mid
      else hi = mid - 1
    }
    const span = M[lo + 1] - M[lo]
    return span > 0 ? S[lo] + (S[lo + 1] - S[lo]) * clamp((y - M[lo]) / span, 0, 1) : S[lo]
  }
  function indexAt(s: number) {
    let lo = 0,
      hi = S.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (S[mid] < s) lo = mid + 1
      else hi = mid
    }
    /* Adjacent strokes can share their endpoint. */
    while (lo + 1 < S.length && S[lo + 1] === S[lo] && S[lo] <= s) lo++
    return lo
  }

  // Skip only invisible ink. A loop can cross the same height several times.
  function toEdge(s: number, edge: number, direction: 1 | -1) {
    let i = indexAt(s)
    const end = direction > 0 ? S.length - 1 : 0
    while (i !== end && (edge - Y[i]) * direction > 0) i += direction
    return S[i]
  }

  function pointAt(s: number) {
    const i = Math.max(1, indexAt(s)),
      k = (s - S[i - 1]) / (S[i] - S[i - 1] || 1)
    return [
      X[i - 1] + (X[i] - X[i - 1]) * k,
      Y[i - 1] + (Y[i] - Y[i - 1]) * k,
      X[i] - X[i - 1],
      Y[i] - Y[i - 1],
    ]
  }

  return { runs, total, introLen, lengthAt, pointAt, toEdge }
}
