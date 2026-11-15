/**
 * 「根据点求函数」内核测试：解析、四种模型、R²、非法输入。
 */
import assert from 'node:assert/strict'
const F = await import('./core/fit.js')

const results = []
function test(name, fn) {
  try { fn(); results.push({ name, ok: true }) }
  catch (e) { results.push({ name, ok: false, msg: e && e.message }) }
}
function near(a, b, tol = 1e-6) { assert.ok(Math.abs(a - b) < tol, a + ' != ' + b) }

test('解析：分号 / 空格 / 括号 / 中文标点', () => {
  for (const t of ['1,3;2,5', '1,3 2,5', '(1,3);(2,5)', '1，3；2，5']) {
    const p = F.parsePoints(t)
    assert.ok(p.ok, t + ' -> ' + p.err)
    assert.equal(p.pts.length, 2)
    near(p.pts[0].x, 1); near(p.pts[1].y, 5)
  }
})

test('解析：错误要说人话', () => {
  assert.equal(F.parsePoints('').ok, false)
  assert.equal(F.parsePoints('1,3').ok, false)          // 只有一个点
  assert.equal(F.parsePoints('1;2,3').ok, false)        // 缺 y
  assert.equal(F.parsePoints('a,b;1,2').ok, false)      // 不是数字
})

test('一次拟合：y = 2x + 1', () => {
  const r = F.fitPoints('1,3;2,5;3,7', 'line')
  assert.ok(r.ok, r.err)
  assert.equal(r.text, 'y = 2x + 1')
  near(r.r2, 1)
})

test('二次拟合：y = x² + 2x + 1', () => {
  const r = F.fitPoints('0,1;1,4;2,9;3,16', 'quad')
  assert.ok(r.ok, r.err)
  assert.equal(r.text, 'y = x² + 2x + 1')
  near(r.r2, 1)
})

test('二次拟合少于 3 个点报错', () => {
  const r = F.fitPoints('1,3;2,5', 'quad')
  assert.equal(r.ok, false)
  assert.ok(r.err.indexOf('3 个点') >= 0, r.err)
})

test('指数拟合：y = 2·e^(0.693x)', () => {
  const r = F.fitPoints('0,2;1,4;2,8', 'exp')
  assert.ok(r.ok, r.err)
  assert.ok(r.text.indexOf('2') >= 0 && r.text.indexOf('e^') >= 0, r.text)
  near(r.r2, 1)
})

test('指数拟合要求 y > 0', () => {
  const r = F.fitPoints('0,0;1,4', 'exp')
  assert.equal(r.ok, false)
  assert.ok(r.err.indexOf('y > 0') >= 0, r.err)
})

test('幂拟合：整数次幂用上标（y = 2·x²）', () => {
  const r = F.fitPoints('1,2;2,8;3,18', 'power')
  assert.ok(r.ok, r.err)
  assert.equal(r.text, 'y = 2·x²')
  near(r.r2, 1)
})

test('幂拟合：非整数次幂保留 ^ 写法', () => {
  const r = F.fitPoints('1,2;4,4;9,6', 'power')
  assert.ok(r.ok, r.err)
  assert.ok(r.text.indexOf('x^0.5') > 0, r.text)
  near(r.r2, 1)
})

test('幂拟合要求 x、y > 0', () => {
  const r = F.fitPoints('0,1;1,2', 'power')
  assert.equal(r.ok, false)
})

test('带噪声的点：R² 在 0~1 之间且不撒谎', () => {
  const r = F.fitPoints('1,2;2,4;3,7;4,8', 'line')
  assert.ok(r.ok, r.err)
  assert.ok(r.r2 > 0.9 && r.r2 < 1, String(r.r2))
})

test('所有 x 相同：拟合不出，给错误而不是 NaN', () => {
  const r = F.fitPoints('2,1;2,5;2,9', 'line')
  assert.equal(r.ok, false)
  assert.ok(r.err.length > 3, r.err)
})

test('可画图的表达式能被 Plot 解析', async () => {
  const r = F.fitPoints('1,3;2,5;3,7', 'line')
  assert.ok(r.ok, r.err)
  assert.ok(r.expr.indexOf('x') >= 0, r.expr)
})

// 括号连写：(1,3)(2,5)(3,7) 也要能解析
test('解析：括号连写 (1,3)(2,5)(3,7)', () => {
  const p = F.parsePoints('(1,3)(2,5)(3,7)')
  assert.ok(p.ok, p.err)
  assert.equal(p.pts.length, 3)
  near(p.pts[1].x, 2); near(p.pts[2].y, 7)
})

test('解析：括号之间带空格', () => {
  const p = F.parsePoints('(1,3) (2,5)')
  assert.ok(p.ok, p.err)
  assert.equal(p.pts.length, 2)
})

const failed = results.filter(r => !r.ok)
for (const r of results) console.log((r.ok ? '  ✓ ' : '  ✗ ') + r.name + (r.ok ? '' : '  -> ' + r.msg))
console.log('\n' + (results.length - failed.length) + '/' + results.length + ' 通过')
if (failed.length) process.exit(1)
