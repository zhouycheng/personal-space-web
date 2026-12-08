// Anchor the drawing to the home page as text, fonts and photos settle.
import { PORTRAIT, FRAME } from '../portrait'
import { SCRIBBLE } from '../scribble'
import { Pen, add, bez, clamp, compileLine, len, mul, parse, sub, unit, type Item, type Pt, type Seg } from './line-geometry'

type Box = { x: number; y: number; w: number; h: number }
type Rect = Box & { r: number; b: number; cx: number; cy: number }
type Asset = { segs: Seg[]; pts: Pt[]; x: number; y: number; w: number; h: number }
type Stroke = { el: SVGPathElement; a: number; b: number; len: number; shown: number }

export function startLine(layoutPhotos?: () => void) {
  const $ = <T extends Element = HTMLElement>(s: string, el: ParentNode = document) =>
    el.querySelector<T>(s)
  const pageEl = $('#page')
  const svgEl = $<SVGSVGElement>('#line')
  const strokes: Stroke[] = []
  const tipEl = $('#tip')

  if (!svgEl || !pageEl || !tipEl) return
  const page = pageEl,
    svg = svgEl,
    tip = tipEl

  /* ---------- Erin's strokes, straight from the Good Bread source ---------- */
  const RAW: Record<string, string> = {
    ground: $('#a-ground')!.getAttribute('d')!,
    under2:
      'M81.3929 4.85662C209.236 8.57393 337.38 1 465.321 1C496.044 1 526.647 2.14043 557.301 3.78533C569.123 4.41973 582.348 3.68178 594.016 5.82077C600.565 7.02126 580.645 6.78493 573.943 6.78493C535.427 6.78493 496.959 5.07087 458.46 5.07087C400.283 5.07087 342.639 8.75387 284.41 7.21344C231.199 5.80579 178.821 9.04271 125.731 10.6415C107.549 11.1891 89.4244 12.3356 71.2293 12.5699C63.4853 12.6695 40.4677 13.4245 48.1073 14.4982C81.114 19.1369 117.536 17.6974 150.759 18.7833C236.319 21.5797 321.777 22.2114 407.388 22.2114C481.095 22.2114 554.711 20.2831 628.445 20.2831C634.423 20.2831 655.259 19.2748 654.998 19.3189C626.668 24.0967 593.884 22.4043 565.304 23.0684C499.485 24.598 433.497 21.2407 367.751 23.4969C327.46 24.8796 287.432 27.8925 247.059 27.9963C205.261 28.1038 163.546 25.8301 121.793 24.5682C98.2648 23.8571 74.8678 23.107 51.4104 21.3544C38.2353 20.37 22.573 22.4702 9.86696 19.3189C7.80353 18.8072 -0.843286 18.3548 1.355 18.3548C9.55677 18.3548 41.2056 14.2142 44.8041 20.2831',
    under: SCRIBBLE,
    circle:
      'M420.067 24.9491C359.244 15.3189 295.637 11.4902 234.231 15.9641C172.204 20.4832 113.549 40.2749 55.2626 60.5967C46.4234 63.6785 -22.3035 83.4055 9.24205 101.285C20.3588 107.585 32.5795 111.957 44.8897 115.383C86.8879 127.072 151.018 136.917 193.032 141.681C252.509 148.423 311.513 149.531 371.197 147.086C429.359 144.704 488.139 144.068 546.148 139.197C558.413 138.167 626.846 136.529 610.869 107.494C600.319 88.3209 582.386 79.2995 562.511 70.3852C487.681 36.8218 404.021 21.8318 323.497 9.75498C286.029 4.13574 245.9 -0.711186 207.715 1.86575C201 2.31892 201.088 2.67033 196.538 3.9111',
    hero: 'M-367 9.39998C-333.207 -0.447585 -290.743 -2.29972 -256.628 7.40599C-229.595 15.0971 -206.777 19.0548 -177.729 19.1886C-76.7695 19.6538 24.815 2.72465 125.63 13.8411C150.697 16.6053 175.31 21.5224 200.486 23.7204C225.184 25.8767 250.1 25.8731 274.905 25.6237C316.381 25.2068 357.553 22.6542 398.608 17.9197C444.73 12.6011 491.639 15.7221 538.048 15.9257C595.119 16.1762 652.251 19.0073 709.288 19.0073C742.165 19.0073 774.23 20.2141 807.202 21.5451C880.552 24.5062 953.466 20.0027 1026.74 21.2732C1063.76 21.915 1096.3 25.7627 1130.78 36.9532C1155.55 44.9929 1176.13 49.6646 1202.9 49.9141C1242.43 50.2824 1282.71 49.4212 1322.23 48.192C1366.64 46.811 1410.99 42.0288 1455.45 42.0288C1463.02 42.0288 1475.47 40.0471 1482 43.6602',
    div1: 'M1061.37 7.78781C947.082 11.5522 832.631 11.3895 718.296 12.6913C671.333 13.226 624.441 14.0509 577.534 16.6896C533.479 19.1679 489.473 23.8219 445.349 24.837C415.852 25.5155 386.282 23.8563 356.77 23.8563C263.614 23.8563 170.052 24.2007 76.9757 20.0843C50.8352 18.9282 24.4786 14.6061 0 4.8457',
    div2: 'M0 77.1685C67.5213 48.4987 138.687 30.944 211.644 22.9084C280.655 15.3074 349.533 15.6425 418.113 27.196C467.048 35.4397 514.639 55.7306 564.852 55.7306C608.623 55.7306 651.048 40.622 692.962 30.1529C729.22 21.0966 764.7 14.1574 802 11.3763C832.763 9.08256 863.945 8.26219 894.774 9.74994C924.022 11.1613 952.944 15.9723 982.078 18.6208C1073.14 26.8995 1165.04 30.4829 1256.41 33.997C1334.16 36.9873 1410.56 32.7665 1487.35 20.395C1504.12 17.6921 1520.55 15.1374 1537.47 13.7418C1548.68 12.817 1559.92 12.0103 1571.1 10.7849C1574.47 10.4154 1573.54 10.5871 1575.47 9.3064',
  }

  const projectMark = $<SVGSVGElement>('#a-rows .project-mark svg')
  if (projectMark) RAW.project = projectMark.querySelector('path')!.getAttribute('d')!

  const polyline = (segs: Seg[], per = 24) => {
    const pts: Pt[] = [segs[0][0]]
    segs.forEach((s) => {
      for (let i = 1; i <= per; i++) pts.push(bez(s, i / per))
    })
    return pts
  }
  const ASSET: Record<string, Asset> = {}
  for (const k in RAW) {
    const segs = parse(RAW[k])
    const pts = polyline(segs)
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity
    pts.forEach(([x, y]) => {
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x)
      y1 = Math.max(y1, y)
    })
    ASSET[k] = { segs, pts, x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
  }
  const portraitSegments = PORTRAIT.map(parse)

  const rand = (seed: number) => () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }

  /* Place one of Erin's strokes inside a box (optionally flipped, tilted, reversed or trimmed). */
  type FitOpts = {
    from?: number
    to?: number
    rot?: number
    flipX?: boolean
    flipY?: boolean
    reverse?: boolean
  }
  function fit(name: string, box: Box, o: FitOpts = {}): Seg[] {
    const A = ASSET[name]
    let segs = A.segs.slice(o.from || 0, o.to === undefined ? undefined : o.to)
    const cx = box.x + box.w / 2,
      cy = box.y + box.h / 2
    const r = ((o.rot || 0) * Math.PI) / 180,
      cos = Math.cos(r),
      sin = Math.sin(r)
    const map = ([px, py]: Pt): Pt => {
      let u = (px - A.x) / A.w,
        v = (py - A.y) / A.h
      if (o.flipX) u = 1 - u
      if (o.flipY) v = 1 - v
      const x = box.x + u * box.w - cx,
        y = box.y + v * box.h - cy
      return [cx + x * cos - y * sin, cy + x * sin + y * cos]
    }
    segs = segs.map((s) => s.map(map) as Seg)
    if (o.reverse) segs = segs.reverse().map((s): Seg => [s[3], s[2], s[1], s[0]])
    return segs
  }

  /* Waypoints from A to B that wander the way one of Erin's long lines does. */
  type AlongOpts = { n?: number; amp?: number; reverse?: boolean; flip?: boolean }
  function along(name: string, A: Pt, B: Pt, o: AlongOpts = {}): Pt[] {
    const P = ASSET[name].pts
    const n = o.n || 9,
      amp = o.amp === undefined ? 1 : o.amp
    const a = P[0],
      b = P[P.length - 1]
    const chord = sub(b, a),
      cl = len(chord),
      cu = unit(chord),
      cn: Pt = [-cu[1], cu[0]]
    const d = sub(B, A),
      dl = len(d),
      du = unit(d),
      dn: Pt = [-du[1], du[0]]
    const out: Pt[] = []
    for (let i = 1; i < n; i++) {
      let q = P[Math.round((i / n) * (P.length - 1))]
      if (o.reverse) q = P[Math.round((1 - i / n) * (P.length - 1))]
      const rel = sub(q, a)
      let t = (rel[0] * cu[0] + rel[1] * cu[1]) / cl
      let s = (rel[0] * cn[0] + rel[1] * cn[1]) / cl
      if (o.reverse) t = 1 - t
      if (o.flip) s = -s
      out.push(add(add(A, mul(du, t * dl)), mul(dn, clamp(s * dl * amp, -90, 90))))
    }
    return out
  }

  /* ---------- measuring the page ---------- */
  let ox = 0,
    oy = 0
  const rect = (el: string | Element): Rect => {
    if (typeof el === 'string') el = $(el)!
    const r = el.getBoundingClientRect()
    const x = r.left - ox,
      y = r.top - oy
    return {
      x,
      y,
      w: r.width,
      h: r.height,
      r: x + r.width,
      b: y + r.height,
      cx: x + r.width / 2,
      cy: y + r.height / 2,
    }
  }
  const baseline = (el: string | Element) => {
    if (typeof el === 'string') el = $(el)!
    const s = document.createElement('span')
    s.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'
    el.appendChild(s)
    const y = s.getBoundingClientRect().bottom - oy
    s.remove()
    return y
  }

  /* ---------- the drawings the pen makes ---------- */

  function drawPortrait(pen: Pen, box: Rect) {
    const k = box.w / FRAME.width
    const place = ([x, y]: Pt): Pt => [box.x + (x - FRAME.x) * k, box.y + (y - FRAME.y) * k]
    const parts = portraitSegments.map((segs) => segs.map((s) => s.map(place) as Seg))
    // Glide in from the left with the pen lifted. The first ink is at the temple.
    const [x, y] = parts[0][0][0]
    pen.start([0, y + Math.min(48, x * 0.25)], [1, -0.25])
    pen.weight(Math.round(heavy * 20) / 20)
    for (const part of parts) pen.lift(part)
    pen.intro = pen.segs.length
  }

  /* One mark per project, in groups of five. */
  const count = Number($('#a-tally')!.dataset.count)
  const TALLY = { groups: Math.ceil(count / 5), gw: 40, gap: 22, mh: 34, row: 22 }
  function tallyLayout() {
    const el = $('#a-tally')!
    const w = el.clientWidth
    const fits = clamp(
      Math.floor((w + TALLY.gap) / (TALLY.gw + TALLY.gap)),
      1,
      TALLY.groups
    )
    const rows = Math.ceil(TALLY.groups / fits)
    const per = Math.ceil(TALLY.groups / rows) // balanced rows: 5 + 5 rather than 8 + 2
    const h = rows * TALLY.mh + (rows - 1) * TALLY.row + 12
    if (el.style.height !== `${h}px`) el.style.height = `${h}px`
    return { per, rows }
  }
  function tally() {
    const { per } = tallyLayout()
    const box = rect('#a-tally')
    const R = rand(60)
    const { gw, gap, mh, row } = TALLY
    const groups: Seg[][][] = []
    for (let g = 0; g < TALLY.groups; g++) {
      const r = Math.floor(g / per),
        c = g % per
      const inRow = Math.min(per, TALLY.groups - r * per)
      const x0 = box.x + (box.w - (inRow * gw + (inRow - 1) * gap)) / 2 + c * (gw + gap)
      const y0 = box.y + 6 + r * (mh + row) + (R() - 0.5) * 4
      const marks: Seg[][] = []
      for (let i = 0; i < 4; i++) {
        const x = x0 + 4 + i * 9.5 + (R() - 0.5) * 2.5
        const top: Pt = [x + (R() - 0.3) * 2.5, y0 + (R() - 0.5) * 5]
        const bot: Pt = [x + (R() - 0.5) * 3.5, y0 + mh + (R() - 0.5) * 5]
        const bow = (R() - 0.5) * 3
        marks.push([
          [
            top,
            [top[0] + bow, top[1] + mh * 0.33],
            [bot[0] + bow, bot[1] - mh * 0.33],
            bot,
          ],
        ])
      }
      const a: Pt = [x0 - 3 + R() * 3, y0 + mh * (0.72 + R() * 0.1)],
        b: Pt = [x0 + gw + 2 + R() * 4, y0 + mh * (0.22 + R() * 0.1)]
      const sag = 3 + R() * 3
      marks.push([
        [
          a,
          [a[0] + (b[0] - a[0]) * 0.33, a[1] + (b[1] - a[1]) * 0.33 + sag],
          [a[0] + (b[0] - a[0]) * 0.66, a[1] + (b[1] - a[1]) * 0.66 + sag],
          b,
        ],
      ])
      groups.push(marks.slice(0, count - g * 5))
    }
    return groups
  }

  /* Leaving the shoulder, the pen eases back to its normal weight */
  function leavePortrait(pen: Pen, end: Pt, reach: number) {
    const from = pen.segs.length
    const dy = end[1] - pen.p[1]
    // Keep the sleeve's tangent until the line is clear of the silhouette.
    pen.mark([[pen.p, add(pen.p, mul(pen.t, dy * 0.66)), [pen.p[0] + reach, end[1] - dy * 0.22], end]])
    ramp(pen, from, heavy, 1, (f) => clamp(f / 0.5, 0, 1))
    pen.weight(1)
  }

  /* split a bezier at t */
  const lerp = (a: Pt, b: Pt, t: number): Pt => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
  ]
  function split(s: Seg, t: number): [Seg, Seg] {
    const a = lerp(s[0], s[1], t),
      b = lerp(s[1], s[2], t),
      c = lerp(s[2], s[3], t)
    const d = lerp(a, b, t),
      e = lerp(b, c, t),
      m = lerp(d, e, t)
    return [
      [s[0], a, d, m],
      [m, e, c, s[3]],
    ]
  }
  const segLen = (s: Seg) =>
    (len(sub(s[1], s[0])) +
      len(sub(s[2], s[1])) +
      len(sub(s[3], s[2])) +
      len(sub(s[3], s[0]))) /
    2
  /* re-weight the strokes from `from` to the end, going from w0 to w1 along their length */
  function ramp(
    pen: Pen,
    from: number,
    w0: number,
    w1: number,
    shape: (f: number) => number
  ) {
    const src = pen.segs.splice(from)
    const pieces: Item[] = []
    src.forEach((s) => {
      if (!Array.isArray(s)) {
        pieces.push(s)
        return
      }
      let rest = s
      for (let k = 6; k > 1; k--) {
        const [l, r] = split(rest, 1 / k)
        pieces.push(l)
        rest = r
      }
      pieces.push(rest)
    })
    const total = pieces.reduce((t, s) => t + (Array.isArray(s) ? segLen(s) : 0), 0) || 1
    let run = 0,
      lastW: number | null = null
    pieces.forEach((s) => {
      if (!Array.isArray(s)) {
        pen.segs.push(s)
        return
      }
      const l = segLen(s),
        f = (run + l / 2) / total
      run += l
      const t = shape(f),
        e = t * t * (3 - 2 * t)
      const w = Math.round((w0 + (w1 - w0) * e) * 20) / 20
      if (w !== lastW) {
        pen.segs.push({ w })
        lastW = w
      }
      pen.segs.push(s)
    })
  }

  function drawProjects(pen: Pen) {
    const rows = rect('#a-rows'), tallyBox = rect('#a-tally')
    const mark = projectMark && rect(projectMark)
    const left = mark?.x ?? rows.x
    const bend = Math.min(68, (left - 4) * 0.7)
    const rail = left - bend
    if (mark) {
      // Leave the outer turn open on the left for the incoming and outgoing strokes.
      const ring = fit('project', mark, { to: -1 })
      pen.go([[rail, mark.y - 10]], [Math.max(0, rail - pen.p[0]), 66])
      pen.stroke(ring)
      pen.loop = [ring[0], ring[ring.length - 1]]
      pen.go([[rail, mark.cy + 30]], [0, 1])
    }

    // Turn below the last row and run straight into the first tally.
    const groups = tally()
    const first = groups[0][0]
    const x = first[0][0][0]
    const via: Pt[] = []
    if (pen.p[1] < rows.b - 52) via.push([rail + 1, rows.b - 24])
    pen.stroke(first, [
      ...via,
      [rail + 22, rows.b + 16],
      [(rail + x) / 2, rows.b + 28],
      [x - 35, tallyBox.y - 10],
    ])
    groups.forEach((marks, g) =>
      marks.forEach((m, i) => {
        if (g || i) pen.lift(m)
      })
    )
  }

  /* Wrap the contact links and tie a bow underneath */
  function bow(pen: Pen, W: number, via: (s: Pt, box: Box) => Pt[]) {
    const K = rect('#a-links')
    const w = Math.min(K.w * 1.42, W - 14),
      h = K.h * (w < K.w * 1.3 ? 3.4 : 3)
    /* sit the loop a little low: the drawn circle bulges up (more so on phones), so this centers the buttons in it */
    const box = { x: K.cx - w / 2, y: K.cy - h * (W < 820 ? 0.38 : 0.45), w, h }
    // Approach from the same side as the incoming stroke on each layout.
    const side = W < 820 ? -1 : 1
    const wrap = fit('circle', box, { flipX: side > 0, flipY: true, to: 10, rot: side * 1.5 })
    pen.stroke(wrap, via(wrap[0][0], box))
    const k = pen.p,
      s = clamp(K.w / 400, 0.6, 1.1)
    const at = (pts: Pt[]) => pts.map(([x, y]): Pt => [k[0] + side * x * s, k[1] + y * s])
    pen.go(
      at([
        [54, -4],
        [108, 4],
        [134, 30],
        [108, 50],
        [52, 32],
        [-2, 3],
      ])
    )
    pen.go(
      at([
        [-58, 0],
        [-112, 12],
        [-130, 40],
        [-98, 54],
        [-46, 30],
        [3, 4],
      ])
    )
    pen.go(
      at([
        [18, 36],
        [22, 72],
        [42, 102],
        [76, 112],
        [98, 100],
      ])
    ) // the loose end
  }

  /* ---------- the route, desktop ---------- */
  function routeDesktop(pen: Pen, W: number, P: Rect) {
    const m = clamp(W * 0.045, 28, 84),
      pad = Math.max(0, (W - 1520) / 2)
    const xl = pad + m,
      xr = W - pad - m

    /* out of the shoulder, down and across the page, shaped like divider-2 */
    const hello = rect('#hello'),
      art = rect('#a-art'),
      copy = rect('.dance-copy')
    const danceTop = Math.min(art.y, copy.y)
    const g1 = Math.max(pen.p[1] + 60, hello.b + (danceTop - hello.b) * 0.4)
    const A1: Pt = [xl + 72, g1 + 34],
      B1: Pt = [xr - 76, g1 - 16]
    leavePortrait(pen, [xl + 48, g1 - 22], P.w * 0.33)
    pen.go([[xl, g1 + 4], A1, ...along('div2', A1, B1, { amp: 0.52 }), B1], [1, 0])

    /* down the right side and under the dance heading */
    const phr = rect('#a-phrase'),
      pb = baseline('#a-phrase')
    const under = fit(
      'under',
      { x: phr.x - 8, y: pb + 6, w: phr.w + 34, h: Math.max(13, phr.w * 0.075) },
      { from: 1 }
    )
    const rx = Math.min(xr + 6, copy.r + 110)
    pen.stroke(under, [[rx, (g1 + pb) / 2]])

    /* Turn the underline into the ground under the dancer and the bird. */
    const ground = rect('#a-ground')
    const gx = (art.r + copy.x) / 2
    pen.stroke(fit('ground', ground), [
      [gx, pb + (ground.y - pb) * 0.43],
      [gx - 6, ground.y - 40],
    ])

    const rows = rect('#a-rows')
    const lx = Math.max(12, Math.min(xl, rows.x - 25))
    pen.go([[lx, ground.b + Math.min(106, ground.x - lx)], [lx, rect('#things-title').cy]], [0, 1])
    drawProjects(pen)
    const T = rect('#a-tally')

    /* out of the last tally, down the right and around the pile of prints */
    const pile = rect('#a-pile'),
      head = rect('.photos-head'),
      note = rect('.tally-note')
    const right = Math.min(W - 15, Math.max(xr, pile.r + 38))
    const g4 = (pile.b + rect('#a-me').y) / 2
    // A single sweep leaves the captions and the gaps between prints clear.
    bow(pen, W, (_s, box) => [
      [pen.p[0] + 24, T.b + 5],
      [right - 72, note.cy],
      [right, head.cy],
      [right - 6, pile.cy],
      [pile.r - 22, pile.b - 10],
      [pile.cx, g4 - 6],
      [box.x - 56, g4 + 52],
      [box.x - 64, box.y - 20],
      [box.x - 12, box.y + box.h * 0.72],
    ])
  }

  /* ---------- the route, phones: a meander that crosses between sections ---------- */
  function routeMobile(pen: Pen, W: number, P: Rect) {
    const e = 10
    const X = (s: number, d = 0) => (s > 0 ? W - e - d : e + d)

    const cross = (side: number, gy: number) => {
      const A: Pt = [X(side, 34), gy - 5],
        B: Pt = [X(-side, 34), gy + 7]
      pen.go([A, ...along(side > 0 ? 'div1' : 'div2', A, B, { amp: 0.7, n: 5 }), B], [-side, 0])
    }
    const copy = rect('.dance-copy'),
      art = rect('#a-art'),
      ground = rect('#a-ground'),
      title = rect('#things-title')
    const seam = (P.b + art.y) / 2 + 6
    leavePortrait(pen, [P.cx - P.w * 0.05, seam], P.w * 0.25)
    const turn = Math.min(50, ground.x - X(-1))
    pen.go([[X(-1, 39), seam + 6], [X(-1), seam + 50], [X(-1), ground.b - turn]], [0, 1])
    pen.stroke(fit('ground', ground, { reverse: true }))
    pen.go([[X(1), ground.y + turn], [X(1, 2), copy.cy], [X(1), copy.b + 12]], [0, 1])
    cross(1, (copy.b + title.y) / 2)
    pen.go([[X(-1), title.cy]], [0, 1])
    drawProjects(pen)

    const T = rect('#a-tally')

    /* under the pile of prints (they sit on top of the line), down to the links */
    const pile = rect('#a-pile'),
      head = rect('.photos-head'),
      note = rect('.tally-note'),
      hi = rect('#a-me')
    const gap = (note.b + head.y) / 2
    pen.go([[pen.p[0] + 20, T.b + 4], [X(1, 18), note.y + 5], [X(1), gap - 40]], [0, 1])
    cross(1, gap)
    const below = (pile.b + hi.y) / 2
    pen.go([
      [X(-1, 1), gap + 48],
      [X(-1, -2), pile.y + pile.h * 0.3],
      [X(-1, 4), pile.y + pile.h * 0.7],
      [X(-1), below - 37],
    ], [0, 1])
    cross(-1, below)

    bow(pen, W, (_s, box) => [
      [X(1), below + 44],
      [X(1, 2), hi.b + 26],
      [Math.min(W - 10, box.x + box.w + 4), box.y + box.h * 0.5],
    ])
  }

  /* The line may run close to the sides of the screen, but never off them. A bezier stays
     inside its control points, so pulling every point in from the edges is enough. */
  function keepOnScreen(pen: Pen, W: number) {
    const m = 4,
      lo = m,
      hi = W - m
    const fix = (q: Pt) => {
      if (q[0] < lo) q[0] = lo
      else if (q[0] > hi) q[0] = hi
    }
    for (const s of pen.segs) {
      if (Array.isArray(s)) s.forEach(fix)
      else if ('lift' in s) fix(s.lift)
    }
  }

  /* ---------- build ---------- */
  const mobileMQ = window.matchMedia('(max-width: 819px)')
  const reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)')
  let drawing: ReturnType<typeof compileLine> | undefined
  let pageTop = 0
  let heavy = 1.6

  function build() {
    layoutPhotos?.()
    tallyLayout()
    const o = page.getBoundingClientRect()
    ox = o.left
    oy = o.top
    // Resize and font events remeasure the document before the next scroll animation.
    pageTop = oy + window.scrollY
    // Match the line's CSS box even while the previous SVG extends past the page.
    const W = o.width,
      H = o.height
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`)
    svg.setAttribute('width', String(W))
    svg.setAttribute('height', String(H))

    const P = rect('#a-portrait')
    heavy = clamp(P.w * 0.009, 1.9, 3.2) / (mobileMQ.matches ? 1.75 : 2)
    const pen = new Pen()
    try {
      drawPortrait(pen, P)
      ;(mobileMQ.matches ? routeMobile : routeDesktop)(pen, W, P)
      keepOnScreen(pen, W)
    } catch (err) {
      console.error(err)
      return false
    }
    drawing = compileLine(pen, mobileMQ.matches ? 1.75 : 2, innerHeight * 0.28)
    const { runs } = drawing

    /* reuse <path> elements between rebuilds */
    while (strokes.length < runs.length) {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      el.setAttribute('fill', 'none')
      svg.appendChild(el)
      strokes.push({ el, a: 0, b: 0, len: 0, shown: -1 })
    }
    while (strokes.length > runs.length) strokes.pop()!.el.remove()
    runs.forEach((r, i) => {
      const st = strokes[i]
      Object.assign(st, { a: r.a, b: r.b, len: Math.max(0.1, r.b - r.a), shown: -1 })
      // Each lifted portrait stroke has its own path. The two eyes follow the first eyebrow.
      st.el.setAttribute('class', i === 2 || i === 3 ? 'stroke portrait-eye' : 'stroke')
      st.el.style.strokeWidth = `${r.w.toFixed(2)}px`
      st.el.setAttribute('d', r.d)
      st.el.setAttribute('pathLength', st.len.toFixed(2))
    })
    return true
  }

  /* ---------- drawing ---------- */
  let drawn = 0, raf = 0, last = 0
  const restoring = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming)?.type === 'back_forward'
  let opening = !reduceMQ.matches && window.scrollY <= 0 && !location.hash && !restoring
  const start = performance.now()

  /* how far the line should be drawn for a given scroll position */
  function goal(sy: number) {
    const vh = window.innerHeight
    const { introLen, lengthAt } = drawing!
    const y = sy - pageTop
    const beyondShoulder = Math.max(0, lengthAt(y + vh) - introLen)
    return introLen + beyondShoulder * clamp(sy / (vh * 0.12), 0, 1)
  }

  function paint() {
    const { pointAt, total, introLen } = drawing!
    for (const st of strokes) {
      const local = clamp(drawn - st.a, 0, st.len)
      const v = local <= 0.01 ? 0 : local >= st.len - 0.01 ? st.len : local
      if (v === st.shown) continue
      st.shown = v
      st.el.style.visibility = v ? '' : 'hidden'
      st.el.style.strokeDasharray =
        v >= st.len ? 'none' : `${v.toFixed(2)} ${(st.len + 1).toFixed(2)}`
    }
    const [x, y, dx, dy] = pointAt(clamp(drawn, 0, total))
    // Lean the quill inwards as the nib approaches the right margin.
    const edge = clamp((x / svg.viewBox.baseVal.width - 0.68) / 0.25, 0, 1)
    const lean = (dx / (Math.hypot(dx, dy) || 1)) * 14 - edge * 78
    tip.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
    tip.style.setProperty('--tilt', `${lean.toFixed(1)}deg`)
    svg.classList.toggle('portrait-ready', drawn >= introLen)
    tip.classList.toggle('on', drawn > 0 && drawn < total - 2 && drawn !== introLen)
  }

  function tick(now: number) {
    raf = 0
    if (!drawing) return
    const scroll = Math.max(0, window.scrollY)
    const dt = clamp(now - last, 0, 32)
    last = now
    const target = goal(scroll)
    const top = scroll - pageTop
    const nib = drawing.pointAt(drawn)[1] - top
    if (drawn < target && nib < -innerHeight * 0.1) {
      opening = false
      drawn = Math.min(target, drawing.toEdge(drawn, top, 1))
    } else if (drawn > target && nib > innerHeight * 1.1) {
      drawn = Math.max(target, drawing.toEdge(drawn, top + innerHeight, -1))
    }
    if (opening) {
      const progress = clamp((now - start) / 2850, 0, 1)
      opening = progress < 1
      drawn = progress * drawing.introLen
    } else {
      // Limit actual pen travel, including long horizontal strokes and both turns of the circle.
      const gap = target - drawn
      const step = dt * (mobileMQ.matches ? 0.68 : 0.9)
      drawn = Math.abs(gap) < 0.5 ? target : drawn + clamp(gap * (1 - Math.exp(-dt / 115)), -step, step)
    }
    paint()
    if (opening || drawn !== target) chase()
  }

  function chase() {
    if (!raf && !reduceMQ.matches) {
      raf = requestAnimationFrame(tick)
    }
  }

  function align() {
    if (!drawing) return
    if (reduceMQ.matches || window.scrollY > 0) opening = false
    if (opening) return
    cancelAnimationFrame(raf)
    raf = 0
    drawn = reduceMQ.matches ? drawing.total : goal(window.scrollY)
    paint()
  }

  /* rebuild at most once a frame while the window is being resized */
  let pending = 0,
    started = false
  const rebuild = () => {
    if (!started || pending) return
    pending = requestAnimationFrame(() => {
      pending = 0
      if (!build()) return
      if (raf && !reduceMQ.matches) paint()
      else align()
    })
  }

  function startUp() {
    /* if the route can't be built, leave the page as is: GoodBread.astro shows the finished portrait */
    if (!build()) return
    /* the line is on; the page's fallback drawing stays hidden */
    document.documentElement.setAttribute('data-line', '')
    started = true
    if (reduceMQ.matches || restoring) align()
    else {
      paint()
      chase()
    }
  }

  window.addEventListener('scroll', chase, { passive: true })
  let portraitVisible = false
  const syncBlink = () => svg.classList.toggle('in-view', portraitVisible && !document.hidden)
  new IntersectionObserver(([entry]) => {
    portraitVisible = entry.isIntersecting
    syncBlink()
  }).observe($('#a-portrait')!)
  document.addEventListener('visibilitychange', syncBlink)
  window.addEventListener('pageshow', event => {
    if (event.persisted || restoring) requestAnimationFrame(align)
  })
  window.addEventListener('resize', rebuild)
  if ('ResizeObserver' in window) new ResizeObserver(rebuild).observe(page)
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(rebuild)
  window.addEventListener('load', rebuild)
  reduceMQ.addEventListener && reduceMQ.addEventListener('change', rebuild)
  mobileMQ.addEventListener && mobileMQ.addEventListener('change', rebuild)
  startUp()
}
