/**
 * 三角函数表内核测试：精确值、浮点值对拍、弧度约分、反三角
 */
import * as T from './core/trig.js'

let pass = 0, fail = 0
function ok(cond, name) {
  if (cond) { pass++; return }
  fail++
  console.log('  ✗ ' + name)
}
function eq(a, b, name) { ok(String(a) === String(b), name + ' (期望 ' + b + '，实际 ' + a + ')') }

/* 1. 表结构 */
eq(T.FNS.length, 6, '六个函数')
eq(T.ANGLES.length, 19, '19 个特殊角')
eq(T.ANGLES[0].deg, 0, '首行 0°')
eq(T.ANGLES[T.ANGLES.length - 1].deg, 360, '末行 360°')
ok(T.FNS.every(function (f) { return !!f.cn }), '每个函数有中文名')
ok(T.ANGLES.every(function (a) { return typeof a.rad === 'string' && a.rad.length > 0 }), '每行都有弧度文字')

/* 2. 常见精确值 */
eq(T.exact(30, 'sin'), '1/2', 'sin30 = 1/2')
eq(T.exact(30, 'cos'), '√3/2', 'cos30 = √3/2')
eq(T.exact(45, 'tan'), '1', 'tan45 = 1')
eq(T.exact(60, 'cot'), '√3/3', 'cot60 = √3/3')
eq(T.exact(90, 'tan'), '—', 'tan90 无定义')
eq(T.exact(0, 'cot'), '—', 'cot0 无定义')
eq(T.exact(180, 'sin'), '0', 'sin180 = 0')
eq(T.exact(270, 'cos'), '0', 'cos270 = 0')
eq(T.exact(150, 'cos'), '-√3/2', 'cos150 带符号')
eq(T.exact(22.5, 'sin'), null, '非特殊角返回 null')
eq(T.exact(30, 'nope'), null, '未知函数名返回 null')

/* 3. 浮点值与精确值对拍 */
function numOf(txt) {
  // 把表里的写法（√6、2√3/3、(√6 − √2)/4、-1）变成可求值的 JS
  if (txt === '—') return NaN
  let js = String(txt).replace(/√\s*(\d+)/g, 'Math.sqrt($1)')
  js = js.replace(/−/g, '-').replace(/×/g, '*')
  js = js.replace(/(\d)\s*Math\./g, '$1*Math.')
  js = js.replace(/\)\s*Math\./g, ')*Math.')
  js = js.replace(/Math\.sqrt\((\d+)\)\s*\(/g, 'Math.sqrt($1)*(')
  // eslint-disable-next-line no-new-func
  return Function('return (' + js + ')')()
}

const CASES = [[0, 'sin'], [30, 'sin'], [45, 'cos'], [60, 'tan'], [120, 'sin'], [135, 'cot'],
  [150, 'sec'], [210, 'csc'], [315, 'cos'], [330, 'tan'], [15, 'sin'], [75, 'cos']]
let numOK = 0
CASES.forEach(function (c) {
  const deg = c[0], fn = c[1]
  const tv = numOf(T.exact(deg, fn))
  const v = T.value(fn, deg)
  if (Math.abs(tv - v) <= 1e-12 * Math.max(1, Math.abs(v))) numOK++
  else console.log('  ✗ ' + fn + deg + ' 精确 ' + tv + ' 浮点 ' + v)
})
eq(numOK, CASES.length, '精确值与浮点值一致')

/* 4. 无定义点的浮点值 */
ok(isNaN(T.value('tan', 90)), 'tan90 浮点为 NaN')
ok(isNaN(T.value('cot', 0)), 'cot0 浮点为 NaN')
ok(isNaN(T.value('sec', 270)), 'sec270 浮点为 NaN')
ok(!isNaN(T.value('tan', 89.9)), 'tan89.9 有值')

/* 5. 弧度文字 */
eq(T.radText(0), '0', '0° → 0')
eq(T.radText(30), 'π/6', '30° → π/6')
eq(T.radText(45), 'π/4', '45° → π/4')
eq(T.radText(90), 'π/2', '90° → π/2')
eq(T.radText(180), 'π', '180° → π')
eq(T.radText(360), '2π', '360° → 2π')
eq(T.radText(270), '3π/2', '270° → 3π/2')
eq(T.radText(150), '5π/6', '150° → 5π/6')
ok(T.radText(22.5).indexOf('22.5') === 0, '非 15° 整数倍退回「度 = 小数」')

/* 6. rowAt */
const r30 = T.rowAt(30)
eq(r30.rad, 'π/6', 'rowAt 带弧度')
eq(r30.cells.length, 6, 'rowAt 六列')
eq(r30.cells[0].txt, '1/2', 'rowAt sin 精确值')
ok(Math.abs(r30.cells[0].num - 0.5) < 1e-12, 'rowAt 带浮点值')
const r22 = T.rowAt(22.5)
eq(r22.cells[0].txt, '0.3827', '表外角给四位小数')
ok(Math.abs(r22.cells[0].num - Math.sin(22.5 * Math.PI / 180)) < 1e-12, '表外角浮点正确')

/* 7. 反三角 */
eq(T.inverse('asin', 0.5), '30°', 'arcsin 1/2 = 30°')
eq(T.inverse('acos', 0.5), '60°', 'arccos 1/2 = 60°')
eq(T.inverse('atan', 1), '45°', 'arctan 1 = 45°')
eq(T.inverse('asin', 1), '90°', 'arcsin 1 = 90°')
eq(T.inverse('acos', 1), '0°', 'arccos 1 = 0°')
eq(T.inverse('asin', 0.123), null, '非特殊值返回 null')
eq(T.INV_FNS.length, 3, '三个反三角')

/* 8. 三角恒等式（数值层） */
let idOK = 0
T.ANGLES.forEach(function (a) {
  const s = T.value('sin', a.deg), c = T.value('cos', a.deg)
  if (Math.abs(s * s + c * c - 1) < 1e-12) idOK++
})
eq(idOK, T.ANGLES.length, 'sin²+cos²=1 对每个角都成立')
let recOK = 0
T.ANGLES.forEach(function (a) {
  const s = T.value('sin', a.deg), csc = T.value('csc', a.deg)
  if (isNaN(s) || isNaN(csc)) { recOK++; return }
  if (Math.abs(s * csc - 1) < 1e-12) recOK++
})
eq(recOK, T.ANGLES.length, 'sin·csc=1（任一侧无定义则跳过）')

console.log('\ntrig: ' + pass + ' passed, ' + fail + ' failed')
if (fail) process.exit(1)
