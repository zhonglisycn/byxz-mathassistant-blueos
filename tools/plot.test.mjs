/**
 * 函数图像（graph.js）行为测试：bash tools/run-tests.sh
 *
 * 这一份替代旧的 tools/plot.test.mjs（旧版测的是已删除的 core/plot.js：
 * sample/columnBars 那套"把采样点折成 div 竖条"的实现）。
 * 现在图像页是 canvas 直绘，测试只关心内核算得对不对：
 * 采样点数、断点（NaN/极点）、自适应纵轴、刻度、值表、缩放视窗。
 */
import assert from 'node:assert/strict'
const G = await import('./core/graph.js')

const results = []
function test(name, fn) {
  try { fn(); results.push({ name, ok: true }) }
  catch (e) { results.push({ name, ok: false, msg: e && e.message }) }
}
function section(t) { console.log('\n=== ' + t + ' ===') }

/** 画一张图（400×200 是页面上的实际尺寸之一） */
function draw(expr, opts) {
  return G.plot(expr, Object.assign({ xmin: -8, xmax: 8, n: 121, w: 400, h: 200 }, opts || {}))
}

section('编译与求值')

test('正常表达式能编译', () => {
  const c = G.makeCurve('sin(x)')
  assert.equal(c.ok, true)
  assert.ok(Math.abs(c.f(Math.PI / 2) - 1) < 1e-12)
})

test('语法错误返回 ok=false 并带原因', () => {
  const c = G.makeCurve('x^2+(')
  assert.equal(c.ok, false)
  assert.ok(String(c.err).length > 0)
})

test('空表达式不算可画', () => {
  assert.equal(G.makeCurve('   ').ok, false)
})

test('编译一次按点求值：400 点 < 60ms', () => {
  const c = G.makeCurve('sin(x)*x^2+3*x-1')
  const t0 = Date.now()
  let acc = 0
  for (let i = 0; i < 400; i++) acc += c.f(i / 40)
  assert.ok(Date.now() - t0 < 60, '400 点求值超时')
  assert.ok(isFinite(acc))
})

test('除零给 NaN，不抛异常', () => {
  const c = G.makeCurve('1/x')
  assert.ok(Number.isNaN(c.f(0)))
})

section('采样与断点')

test('采样点数与区间端点正确', () => {
  const r = draw('x^2', { n: 61 })
  assert.equal(r.ok, true)
  assert.equal(r.dots.length, 61)
  const first = r.dots[0]
  assert.ok(first.px >= 0 && first.px <= 400)
})

test('定义域外的点不画（sqrt(x) 左半边没有点）', () => {
  const r = draw('sqrt(x)', { xmin: -8, xmax: 8, n: 81 })
  assert.equal(r.ok, true)
  assert.ok(r.dots.length < 81, '左半边的点应该被丢掉')
  for (const d of r.dots) assert.ok(d.py <= 200)
})

test('整段无定义时明确报错', () => {
  const r = draw('sqrt(-1-x^2)')
  assert.equal(r.ok, false)
  assert.ok(String(r.err).length > 0)
})

test('1/x 在 x=0 断开：相邻点不跨整屏', () => {
  const r = draw('1/x', { xmin: -5, xmax: 5, n: 201 })
  assert.equal(r.ok, true)
  let big = 0
  for (let i = 1; i < r.dots.length; i++) {
    const dy = Math.abs(r.dots[i].py - r.dots[i - 1].py)
    if (dy > big) big = dy
  }
  assert.ok(big < 200, '极点左右不该连成一根通天柱')
})

test('采样点数被夹在 21–401', () => {
  assert.equal(draw('x', { n: 5 }).dots.length, 21)
  assert.equal(draw('x', { n: 9999 }).dots.length, 401)
})

section('自适应纵轴')

test('x^2 的纵轴包含 0', () => {
  const r = draw('x^2', { xmin: -3, xmax: 3, n: 121 })
  assert.ok(r.ymin <= 0 && r.ymax >= 9)
})

test('多曲线共用纵轴：取并集而不是各画各的', () => {
  const view = { xmin: -6, xmax: 6, ymin: -10, ymax: 10 }
  const a = G.makeCurve('x^2')
  const b = G.makeCurve('0.2*x^2')
  const y = G.autoY([a, b], view, 121)
  assert.ok(y.lo <= 0)
  assert.ok(y.hi >= 30, '应覆盖 x^2 的最大值')
})

test('tan 的纵轴不会被子把图压平', () => {
  const r = draw('tan(x)', { xmin: -8, xmax: 8, n: 241 })
  assert.equal(r.ok, true)
  assert.ok(r.ymax - r.ymin < 1e4, '纵轴范围应该有界')
})

section('刻度与数字格式')

test('刻度取整到 1/2/5×10^n，并包含 0', () => {
  const t = G.niceTicks(-10, 10, 5)
  assert.ok(t.length >= 4 && t.length <= 12)
  assert.ok(t.indexOf(0) >= 0)
})

test('刻度间距一致', () => {
  const t = G.niceTicks(0, 10, 5)
  const step = t[1] - t[0]
  for (let i = 1; i < t.length; i++) {
    assert.ok(Math.abs((t[i] - t[i - 1]) - step) < 1e-9)
  }
})

test('刻度文字：千位不加 k，万起用 k，百万起用 M', () => {
  assert.equal(G.formatTick(1000, 1000), '1000')
  assert.equal(G.formatTick(10000, 1000), '10k')
  assert.equal(G.formatTick(2000000, 1000000), '2M')
  assert.equal(G.formatTick(0, 1), '0')
})

section('视窗映射')

test('端点与中点映射正确', () => {
  const v = G.makeView({ xmin: -4, xmax: 4, ymin: -2, ymax: 2, box: { w: 400, h: 200 } })
  assert.equal(v.toX(-4), 0)
  assert.equal(v.toX(4), 400)
  assert.equal(v.toY(2), 0)
  assert.equal(v.toY(-2), 200)
  assert.ok(Math.abs(v.toX(0) - 200) < 1e-9)
})

section('缩放与平移')

test('放大 2 倍：区间减半、中心不动', () => {
  const v = { xmin: -10, xmax: 10, ymin: -10, ymax: 10 }
  const z = G.zoomView(v, 2, 0, 0)
  assert.equal(z.xmax - z.xmin, 10)
  assert.equal((z.xmin + z.xmax) / 2, 0)
})

test('缩到极限不会翻掉', () => {
  let v = { xmin: -10, xmax: 10, ymin: -10, ymax: 10 }
  for (let i = 0; i < 200; i++) v = G.zoomView(v, 2, 0, 0)
  assert.ok(v.xmax > v.xmin)
  assert.ok(v.xmax - v.xmin >= 1e-4 * 2)
})

test('平移：向右拖 40px 视窗左移，向下拖 24px 视窗上移', () => {
  const v = { xmin: -10, xmax: 10, ymin: -10, ymax: 10, box: { w: 400, h: 200 } }
  const a = G.panView(v, 40, 0)
  assert.ok(Math.abs(a.xmin - (-12)) < 1e-9)
  const b = G.panView(v, 0, 24)
  assert.ok(Math.abs(b.ymin - (-7.6)) < 1e-9)   // 24/200 × 20 = 2.4，视窗上移
  assert.ok(Math.abs(b.ymax - 12.4) < 1e-9)
})

section('取点与值表')

test('probe：f(x) 与数值导数都对', () => {
  const c = G.makeCurve('x^2')
  const p = G.probe(c, 3, 1e-6)
  assert.ok(Math.abs(p.y - 9) < 1e-9)
  assert.ok(Math.abs(p.d - 6) < 1e-3)
})

test('probe：定义域外给 NaN，不抛', () => {
  const c = G.makeCurve('sqrt(x)')
  const p = G.probe(c, -1, 1e-6)
  assert.ok(Number.isNaN(p.y))
})

test('值表按步长给行，含导数', () => {
  const t = G.tableFn(x => x * x, { xmin: 0, xmax: 2, step: 1, f2: x => 2 * x })
  assert.equal(t.ok, true)
  assert.equal(t.rows.length, 3)
  assert.equal(t.rows[1].y, 1)
  assert.equal(t.rows[1].d, 2)
})

test('值表遇到无定义行：标 ok=false 但仍占一行', () => {
  const t = G.table('sqrt(x)', { xmin: -1, xmax: 1, step: 1 })
  assert.equal(t.ok, true)
  assert.equal(t.rows[0].ok, false)
  assert.equal(t.rows[1].ok, true)
})

section('预设')

test('12 个预设全部可画', () => {
  const list = G.presets()
  assert.equal(list.length, 12)
  for (const p of list) {
    const r = draw(p.expr, { xmin: -8, xmax: 8 })
    assert.equal(r.ok, true, p.expr + ' 画不出来')
  }
})

const bad = results.filter(r => !r.ok)
for (const r of results) console.log((r.ok ? '  ✓ ' : '  ✗ ') + r.name + (r.ok ? '' : ' — ' + r.msg))
console.log('\n' + (results.length - bad.length) + '/' + results.length + ' 通过')
process.exit(bad.length ? 1 : 0)
