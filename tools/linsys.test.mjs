/**
 * 多元一次方程组测试：解析、消元、无解/无穷多解、非线性的拒绝。
 */
import assert from 'node:assert/strict'
const L = await import('./core/linsys.js')

const results = []
function test(name, fn) {
  try { fn(); results.push({ name, ok: true }) }
  catch (e) { results.push({ name, ok: false, msg: e && e.message }) }
}
function near(a, b, tol = 1e-9) { assert.ok(Math.abs(a - b) < tol, a + ' != ' + b) }

test('二元：x+y=6，x-y=2 → 4,2', () => {
  const r = L.solveSystemText('x+y=6;x-y=2')
  assert.ok(r.ok, r.err)
  assert.equal(r.kind, 'unique')
  near(r.values[0], 4); near(r.values[1], 2)
})

test('三元：x+y+z=6，2x-y=1，z=2', () => {
  const r = L.solveSystemText('x+y+z=6；2x-y=1；z=2')
  assert.ok(r.ok, r.err)
  assert.deepEqual(r.vars, ['x', 'y', 'z'])
  near(r.values[0], 5 / 3); near(r.values[1], 7 / 3); near(r.values[2], 2)
})

test('五元：上限刚好支持', () => {
  const r = L.solveSystemText('x+y+z+u+v=15;x-y=1;2z=6;u=2;v=x')
  assert.ok(r.ok, r.err)
  assert.equal(r.vars.length, 5)
  near(r.values[0], 11 / 3); near(r.values[1], 8 / 3)
  near(r.values[2], 3); near(r.values[3], 2); near(r.values[4], 11 / 3)
})

test('六元会明确报错', () => {
  const r = L.solveSystemText('x+y+z+u+v+w=1')
  assert.equal(r.ok, false)
  assert.ok(/最多支持 5 个未知数/.test(r.err), r.err)
})

test('无解：x+y=1，x+y=2', () => {
  const r = L.solveSystemText('x+y=1;x+y=2')
  assert.ok(r.ok, r.err)
  assert.equal(r.kind, 'none')
})

test('无穷多解：x+y=1，2x+2y=2', () => {
  const r = L.solveSystemText('x+y=1;2x+2y=2')
  assert.ok(r.ok, r.err)
  assert.equal(r.kind, 'infinite')
})

test('一条方程一个未知数：2x+3=7 → 2', () => {
  const r = L.solveSystemText('2x+3=7')
  assert.ok(r.ok, r.err)
  near(r.values[0], 2)
})

test('负系数与移项：3x-2y=1，-x+4y=9', () => {
  const r = L.solveSystemText('3x-2y=1;-x+4y=9')
  assert.ok(r.ok, r.err)
  near(r.values[0], 11 / 5); near(r.values[1], 14 / 5)
})

test('非线性（x^2、x*y、x/y）被拒绝并给出人话错误', () => {
  for (const src of ['x^2+y=3', 'x*y=6;x+y=5', 'x/y=2;x+y=3']) {
    const r = L.solveSystemText(src)
    assert.equal(r.ok, false, src + ' 不该被接受')
    assert.ok(r.err && r.err.length > 3, src + ' 缺少错误文案')
  }
})

test('格式错误：缺等号 / 两个等号', () => {
  assert.equal(L.solveSystemText('x+y').ok, false)
  assert.equal(L.solveSystemText('x=y=1').ok, false)
})

test('空输入给提示', () => {
  const r = L.solveSystemText('')
  assert.equal(r.ok, false)
  assert.ok(r.err.indexOf('还没有输入') >= 0)
})

test('展示行：小数在前、精确分数在后', () => {
  const r = L.solveSystemText('x+y+z=6;2x-y=1;z=2')
  const lines = L.formatSystemSolution(r, { exactFirst: false })
  assert.equal(lines.length, 2)
  assert.ok(lines[0].indexOf('1.666666667') >= 0, lines[0])
  assert.ok(lines[1].indexOf('5/3') >= 0, lines[1])
})

test('展示行：exactFirst 时分数在前', () => {
  const r = L.solveSystemText('x+y+z=6;2x-y=1;z=2')
  const lines = L.formatSystemSolution(r, { exactFirst: true })
  assert.ok(lines[0].indexOf('5/3') >= 0, lines[0])
})

test('整数解不出现小数尾巴', () => {
  const r = L.solveSystemText('x+y=6;x-y=2')
  const lines = L.formatSystemSolution(r, { exactFirst: false })
  assert.equal(lines[0], 'x = 4，y = 2')
})

const failed = results.filter(r => !r.ok)
for (const r of results) console.log((r.ok ? '  ✓ ' : '  ✗ ') + r.name + (r.ok ? '' : '  -> ' + r.msg))
console.log('\n' + (results.length - failed.length) + '/' + results.length + ' 通过')
if (failed.length) process.exit(1)
