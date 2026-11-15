/**
 * 代数内核测试（v2.11.0）：展开、因式分解、解方程、求导、极限、求值。
 * 全部只吃字符串出字符串，和页面里看到的一致。
 */
import assert from 'node:assert/strict'
const A = await import('./core/algebra.js')

const results = []
function test(name, fn) {
  try { fn(); results.push({ name, ok: true }) }
  catch (e) { results.push({ name, ok: false, msg: e && e.message }) }
}
function eq(actual, expect, label) {
  assert.equal(actual, expect, (label || '') + ' 实际得到「' + actual + '」')
}
function throws(fn, part) {
  let msg = ''
  try { fn() } catch (e) { msg = e.message }
  assert.ok(msg, '应当报错但没有')
  if (part) assert.ok(msg.indexOf(part) >= 0, '错误信息不含「' + part + '」：' + msg)
}

/* ---------------- 展开 ---------------- */

test('展开：(x+1)^2', () => eq(A.expandText('(x+1)^2', 'x'), 'x^2 + 2x + 1'))
test('展开：(x+1)(x-1)', () => eq(A.expandText('(x+1)*(x-1)', 'x'), 'x^2 - 1'))
test('展开：(2x+3)^3', () => eq(A.expandText('(2*x+3)^3', 'x'), '8x^3 + 36x^2 + 54x + 27'))
test('展开：负号分配 -(x+2)', () => eq(A.expandText('-(x+2)', 'x'), '-x - 2'))
test('展开：指数过大要报错', () => throws(() => A.expandText('(x+1)^20', 'x'), '指数'))
test('化简：常数折叠', () => eq(A.simplifyText('2*3+4', 'x'), '10'))
test('化简：非多项式保持结构', () => eq(A.simplifyText('sin(x)+sin(x)', 'x'), 'sin(x) + sin(x)'))

/* ---------------- 因式分解 ---------------- */

test('因式：x^2-1', () => eq(A.factorText('x^2-1', 'x'), '(x + 1)(x - 1)'))
test('因式：x^2+2x+1 要合幂', () => eq(A.factorText('x^2+2*x+1', 'x'), '(x + 1)^2'))
test('因式：2x^2+5x+2 提出首项系数', () => eq(A.factorText('2*x^2+5*x+2', 'x'), '2(x + 2)(2x + 1)'))
test('因式：x^3-x', () => eq(A.factorText('x^3-x', 'x'), 'x(x + 1)(x - 1)'))
test('因式：不可分解时原样返回', () => eq(A.factorText('x^2+1', 'x'), 'x^2 + 1'))
test('因式：非多项式报错', () => throws(() => A.factorText('sin(x)', 'x'), '多项式'))

/* ---------------- 解方程 ---------------- */

test('解：一元一次 2x+3=7', () => eq(A.solveText('2*x+3', '7', 'x'), 'x = 2'))
test('解：二次 x^2-5x+6', () => eq(A.solveText('x^2-5*x+6', '0', 'x'), 'x = 2，x = 3'))
test('解：无实根', () => assert.ok(A.solveText('x^2+1', '0', 'x').indexOf('无实数解') === 0))
test('解：三次 x^3-6x^2+11x-6', () => eq(A.solveText('x^3-6*x^2+11*x-6', '0', 'x'), 'x = 1，x = 2，x = 3'))
test('解：恒等式', () => eq(A.solveText('x+1', 'x+1', 'x'), '任意 x 都是解'))
test('解：矛盾式', () => eq(A.solveText('x+1', 'x+2', 'x'), '无解'))
test('解：非整式要报错', () => throws(() => A.solveText('1/x', '0', 'x'), '整式'))

/* ---------------- 求导 ---------------- */

test('导：x^3', () => eq(A.deriveText('x^3', 'x'), '3*x^2'))
test('导：sin(x)', () => eq(A.deriveText('sin(x)', 'x'), 'cos(x)'))
test('导：积法则 x*sin(x)', () => eq(A.deriveText('x*sin(x)', 'x'), 'sin(x) + x*cos(x)'))
test('导：商的法则 1/x', () => eq(A.deriveText('1/x', 'x'), '-1/x^2'))
test('导：链式 sin(x^2)', () => eq(A.deriveText('sin(x^2)', 'x'), 'cos(x^2)*2*x'))
test('导：常数 5', () => eq(A.deriveText('5', 'x'), '0'))

/* ---------------- 极限 ---------------- */

test('限：sin(x)/x → 1', () => eq(A.limitText('sin(x)/x', 'x', '0'), '1'))
test('限：(x^2-1)/(x-1) → 2', () => eq(A.limitText('(x^2-1)/(x-1)', 'x', '1'), '2'))
test('限：1/x → 0（x→∞）', () => eq(A.limitText('1/x', 'x', 'inf'), '0'))
test('限：(3x^2+1)/(x^2-2) → 3', () => eq(A.limitText('(3*x^2+1)/(x^2-2)', 'x', 'inf'), '3'))
test('限：(1+1/x)^x → e', () => eq(A.limitText('(1+1/x)^x', 'x', 'inf'), '2.71828'))
test('限：1/x 在 0 处两侧发散', () => throws(() => A.limitText('1/x', 'x', '0'), '不存在'))
test('限：x/|x| 在 0 处两侧不等', () => throws(() => A.limitText('x/abs(x)', 'x', '0'), '不存在'))

/* ---------------- 求值 / 文本 ---------------- */

test('求值：分数', () => eq(A.evalText('1/3+1/6'), '0.5'))
test('求值：代入变量', () => eq(A.evalText('x^2+1', { x: 3 }), '10'))
test('求值：语法错误要报错', () => throws(() => A.evalText('1+'), ''))
test('文本往返：解析再打印还能解析', () => {
  const p = A.evalText('2*(3+4)^2')
  eq(p, '98')
})

/* ---------------- 汇总 ---------------- */

let pass = 0, fail = 0
for (const r of results) {
  if (r.ok) { pass++; console.log('  ✓ ' + r.name) }
  else { fail++; console.log('  ✗ ' + r.name + ' —— ' + r.msg) }
}
console.log('algebra.test: ' + pass + '/' + (pass + fail) + ' 通过')
if (fail) process.exit(1)
