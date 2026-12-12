import * as S from './core/surd.js'

let pass = 0, fail = 0
function ok(name, cond, extra) {
  if (cond) { pass++; return }
  fail++
  console.log('  ✗ ' + name + (extra === undefined ? '' : '  → ' + extra))
}
function near(a, b, tol) { return Math.abs(a - b) <= (tol === undefined ? 1e-9 : tol) }
function T(src) { const r = S.parseExact(src); return r }

/* ---------- 化简与文本 ---------- */
{
  ok('√8 → 2√2', T('√8').text === '2√2', T('√8').text)
  ok('√9 → 3', T('√9').text === '3', T('√9').text)
  ok('√72 → 6√2', T('√72').text === '6√2', T('√72').text)
  ok('√2 单独', T('√2').text === '√2', T('√2').text)
  ok('√50 → 5√2', T('√50').text === '5√2', T('√50').text)
  ok('√12/3 化简', T('√12/3').text === '2√3/3', T('√12/3').text)
  ok('√(1/2) 有理化', T('√(1/2)').text === '√2/2', T('√(1/2)').text)
}

/* ---------- 合并同类根式 ---------- */
{
  ok('√2 + √8 = 3√2', T('√2+√8').text === '3√2', T('√2+√8').text)
  ok('√12 − √3 = √3', T('√12-√3').text === '√3', T('√12-√3').text)
  ok('√3 − √3 = 0', T('√3-√3').text === '0', T('√3-√3').text)
  ok('1 + √2 不合并', T('1+√2').text === '1 + √2', T('1+√2').text)
  ok('1 − √2 符号', T('1-√2').text === '1 - √2', T('1-√2').text)
}

/* ---------- 乘除与有理化 ---------- */
{
  ok('√2·√6 = 2√3', T('√2*√6').text === '2√3', T('√2*√6').text)
  ok('√3·√3 = 3', T('√3*√3').text === '3', T('√3*√3').text)
  ok('1/√2 = √2/2', T('1/√2').text === '√2/2', T('1/√2').text)
  ok('2/√2 = √2', T('2/√2').text === '√2', T('2/√2').text)
  ok('√6/√2 = √3', T('√6/√2').text === '√3', T('√6/√2').text)
  ok('1/(1+√2) = √2-1', T('1/(1+√2)').text === '-1 + √2', T('1/(1+√2)').text)
}

/* ---------- 展开 ---------- */
{
  const a = T('(1+√2)*(3-√2)')
  ok('(1+√2)(3−√2) = 1+2√2', a.text === '1 + 2√2', a.text)
  const b = T('(√5-1)/(√5+1)')
  ok('(√5−1)/(√5+1) = (3−√5)/2', b.text === '(3 - √5)/2', b.text)
  const c = T('(1+√5)/2')
  ok('黄金比式', c.text === '(1 + √5)/2', c.text)
}

/* ---------- 幂与嵌套 ---------- */
{
  ok('(√2)^2 = 2', T('(√2)^2').text === '2', T('(√2)^2').text)
  ok('(√2)^3 = 2√2', T('(√2)^3').text === '2√2', T('(√2)^3').text)
  ok('(√2)^-1 = √2/2', T('(√2)^-1').text === '√2/2', T('(√2)^-1').text)
  ok('√√16 = 2', T('√√16').text === '2', T('√√16').text)
  ok('√(√2) 无解返回失败', T('√(√2)').ok === false)
}

/* ---------- 数值一致性 ---------- */
{
  const cases = ['√8', '√2+√8', '√12-√3', '√2*√6', '1/√2', '√(1/2)', '(1+√2)*(3-√2)', '(√5-1)/(√5+1)']
  let allGood = true
  for (const src of cases) {
    const r = S.parseExact(src)
    if (!r.ok) { allGood = false; break }
    // 用 JS 自身的数值结果对拍（同一套 Math.sqrt，误差应在 1e-12）
    const jsSrc = src.replace(/√\s*(\d+(?:\.\d+)?)/g, 'Math.sqrt($1)').replace(/√\s*\(/g, 'Math.sqrt(')
    const js = Function('return ' + jsSrc)()
    if (!near(r.num, js, 1e-12)) { allGood = false; console.log('    ' + src + ': ' + r.num + ' vs ' + js) }
  }
  ok('8 组数值对拍', allGood)
}

/* ---------- 拒绝非法输入（应退回数值路径） ---------- */
{
  ok('空串失败', T('').ok === false)
  ok('含 x 失败', T('x+1').ok === false)
  ok('sin 失败', T('sin(1)').ok === false)
  ok('π 失败', T('π').ok === false)
  ok('小数 √0.25 = 0.5', T('√0.25').text === '1/2', T('√0.25').text)
}

/* ---------- 不该抛异常 ---------- */
{
  let threw = false
  try { S.parseExact('√('); S.parseExact('根号'); S.surdText(S.norm([{ m: 0, n: 1, d: 1 }])) } catch (e) { threw = true }
  ok('坏输入不抛', !threw)
}

console.log('surd: ' + pass + ' passed, ' + fail + ' failed')
if (fail) process.exit(1)
