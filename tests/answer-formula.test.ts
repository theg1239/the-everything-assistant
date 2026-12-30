import assert from 'node:assert/strict'
import test from 'node:test'
import { evaluate, figure } from '../lib/answers/formula'

const inputs = new Map([
  ['missed', 2],
  ['constructor', 1],
  ['__proto__', 2],
])
test('calculates with precedence, comparisons, functions and conditionals', () => {
  const calc = (s: string) => evaluate(s, inputs)
  assert.equal(figure(calc('29 / (37 + missed) * 100'), '%'), '74.36%')
  assert.equal(calc('29/(37+missed)*100 < 75'), 1)
  assert.equal(calc('missed == 2 ? max(1,round(3.7),min(4,6)) : 1/0'), 4)
  assert.equal(calc('-floor(3.5)+abs(-2)*ceil(1.2)%3'), -2)
  assert.equal(calc('1?0?1:2:3'), 2)
  assert.equal(calc('1 - 2 - 3'), -4)
})
test('invalid or excessive formulas cannot execute code or return nonfinite figures', () => {
  for (const s of [
    '',
    'foo',
    '1/0',
    'min(1,1/0)',
    '0%0',
    '1/0 > 0',
    'abs(1,2)',
    'Math.max(1,2)',
    '1 +',
    'constructor',
    '__proto__',
    'toString(5)',
    'constructor.constructor("return 3")()',
    'missed=1',
    '[1]',
    '1;alert(1)',
    '1 '.repeat(100000),
    '('.repeat(50) + '1' + ')'.repeat(50),
    '-'.repeat(40) + '1',
    '1?'.repeat(30) + '1' + ':2'.repeat(30),
  ]) {
    assert.equal(figure(evaluate(s, inputs), '%'), 'not available', s.slice(0, 40))
  }
})
