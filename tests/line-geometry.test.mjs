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
