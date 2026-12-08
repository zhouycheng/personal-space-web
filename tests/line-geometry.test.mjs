import assert from 'node:assert/strict'
import test from 'node:test'
import { compileLine, Pen } from '../src/reference/scripts/line-geometry.ts'

test('a lifted pen travels to the next stroke without drawing a connection', () => {
  const pen = new Pen().start([0, 0], [0, 1])
  pen.mark([[[0, 0], [0, 5], [0, 5], [0, 10]]])
  pen.intro = pen.segs.length
  pen.lift([[[0, 20], [0, 25], [0, 25], [0, 30]]])

  const drawing = compileLine(pen, 2)
  assert.equal(drawing.introLen, 10)
  assert.equal(drawing.total, 30)
  assert.deepEqual(drawing.runs.map(({ a, b }) => [a, b]), [[0, 10], [20, 30]])
  assert.deepEqual(drawing.pointAt(15).slice(0, 2), [0, 15])
  assert.equal(drawing.lengthAt(30), 30)
})

test('a wide horizontal stroke and a loop advance over many scroll positions', () => {
  const pen = new Pen().start([0, 0], [0, 1])
  pen.mark([[[0, 0], [0, 30], [0, 75], [0, 100]]])
  pen.intro = pen.segs.length
  pen.mark([
    [[0, 100], [0, 140], [0, 180], [0, 200]],
    [[0, 200], [200, 200], [400, 200], [600, 200]],
    [[600, 200], [700, 200], [600, 120], [560, 200]],
    [[560, 200], [560, 240], [560, 340], [560, 400]],
  ])
  const { lengthAt, introLen, total } = compileLine(pen, 2)
  assert.equal(lengthAt(100), introLen)
  assert.equal(lengthAt(400), total)
  for (let y = 101; y <= 400; y++) {
    const step = lengthAt(y) - lengthAt(y - 1)
    assert.ok(step > 0 && step <= 6.001, `at y=${y}, advanced ${step}`)
  }
  const view = compileLine(pen, 2, 80)
  for (let bottom = 110; bottom <= 420; bottom++) {
    const [, y] = view.pointAt(view.lengthAt(bottom))
    assert.ok(y <= bottom, `at bottom=${bottom}, the nib left the viewport at ${y}`)
  }
  assert.equal(view.lengthAt(420), total)
})

test('the pen catches up to the viewport edge and completes a marked loop in one pass', () => {
  const pen = new Pen().start([0, 0], [0, 1])
  pen.go([[0, 100]])
  pen.intro = pen.segs.length
  pen.go([[0, 200]])
  const loop = [
    [[0, 200], [0, 170], [100, 170], [100, 200]],
    [[100, 200], [100, 230], [0, 230], [0, 200]],
  ]
  pen.loop = loop
  pen.mark(loop)
  pen.mark([[[0, 200], [0, 265], [0, 335], [0, 400]]])
  const drawing = compileLine(pen, 2, 80)
  const { total, pointAt, toEdge, lengthAt } = drawing
  assert.equal(drawing.runs.length, 1)
  assert.ok(Math.abs(pointAt(toEdge(0, 150, 1))[1] - 150) < 6)
  assert.ok(Math.abs(pointAt(toEdge(total, 300, -1))[1] - 300) < 6)
  for (let y = 180; y < 350; y++) {
    const s = lengthAt(y)
    assert.ok(s <= 200.01 || s >= total - 200.01)
  }
})
