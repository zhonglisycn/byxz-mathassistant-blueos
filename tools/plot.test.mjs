/**
 * 函数图像采样测试：node tools/plot.test.mjs
 */
import assert from 'node:assert/strict'
const P = await import('./core/plot.js')

const results = []
function test(name, fn) {
  try { fn(); results.push({ name, ok: true }) }
  catch (e) { results.push({ name, ok: false, msg: e && e.message }) }
}
function section(t) { console.log('\n=== ' + t + ' ===') }

section('采样')

test('采样点数与区间正确', () => {
  const s = P.sample('x^2', { xmin: -3, xmax: 3, n: 61 })
  assert.equal(s.ok, true)
  assert.equal(s.pts.length, 61)
  assert.equal(s.pts[0].x, -3)
  assert.equal(s.pts[60].x, 3)
  assert.ok(Math.abs(s.pts[30].y) < 1e-12, 'x=0 处 y 应为 0')
})

test('定义域外的点保留 NaN，不算失败', () => {
  const s = P.sample('sqrt(x)', { xmin: -4, xmax: 4, n: 41 })
  assert.equal(s.ok, true)
  assert.ok(s.pts[0].y !== s.pts[0].y, 'x<0 处应是 NaN')
  assert.equal(s.pts[40].y, 2)
})

test('整段无定义则报错', () => {
  const s = P.sample('sqrt(x)', { xmin: -10, xmax: -1 })
  assert.equal(s.ok, false)
  assert.ok(s.err)
})

test('表达式非法时报错', () => {
  const s = P.sample('x^2+(', {})
  assert.equal(s.ok, false)
  assert.ok(s.err)
})

section('取值范围（避免渐近线把图压平）')

test('普通函数范围合理', () => {
  const r = P.robustRange(P.sample('x^2', { xmin: -3, xmax: 3, n: 61 }).pts)
  assert.ok(r.ymin < 0 && r.ymax > 9, '实际 ' + JSON.stringify(r))
  assert.ok(r.ymax - r.ymin < 30)
})

test('tan 的范围被裁到可读区间', () => {
  const pts = P.sample('tan(x)', { xmin: -4, xmax: 4, n: 201 }).pts
  const r = P.robustRange(pts)
  assert.ok(r.ymax - r.ymin < 100, '范围被渐近线撑爆了：' + JSON.stringify(r))
})

test('常数函数也能画（不退化）', () => {
  const r = P.robustRange(P.sample('3', { xmin: -1, xmax: 1, n: 21 }).pts)
  assert.ok(r.ymax > r.ymin, '范围不能是 0 高')
})

section('像素映射')

test('映射到底部为 ymin、顶部为 ymax', () => {
  const px = P.toPixels([{ x: 0, y: 0 }, { x: 1, y: 1 }], { w: 100, h: 100 }, { xmin: 0, xmax: 1, ymin: 0, ymax: 1 })
  assert.equal(px.dots.length, 2)
  assert.equal(px.dots[0].px, 0)
  assert.equal(px.dots[0].py, 100)
  assert.equal(px.dots[1].px, 100)
  assert.equal(px.dots[1].py, 0)
  assert.equal(px.ax, 0)
  assert.equal(px.ay, 100)
})

test('超出 y 范围的点被丢掉（渐近线自然断开）', () => {
  const r = P.plot('1/x', { xmin: -5, xmax: 5, n: 201, w: 172, h: 200 })
  assert.equal(r.ok, true)
  assert.ok(r.ax !== null, 'x 范围含 0，y 轴应有位置')
  assert.ok(r.ay !== null, 'y 范围含 0，x 轴应有位置')
  // 极点附近的点必须被丢掉，否则会在图上画出一条竖直的假线
  assert.ok(r.sampled - r.drawn >= 3, '极点附近应丢掉至少 3 个点，实际丢掉 ' + (r.sampled - r.drawn))
  const near0 = r.dots.filter(d => Math.abs(d.px - r.ax) < 2)
  assert.equal(near0.length, 0, '极点两侧 2px 内不应有画出的点，实际 ' + near0.length)
})

test('sin 的整幅曲线都在盒子内', () => {
  const r = P.plot('sin(x)', { xmin: -7, xmax: 7, n: 141, w: 172, h: 200 })
  assert.equal(r.ok, true)
  assert.ok(r.dots.length > 100)
  for (const d of r.dots) {
    assert.ok(d.px >= 0 && d.px <= 172, 'px 越界：' + d.px)
    assert.ok(d.py >= 0 && d.py <= 200, 'py 越界：' + d.py)
  }
})

test('预设里的每个函数都能画出来', () => {
  const list = P.presets()
  assert.ok(list.length >= 10)
  for (const p of list) {
    const r = P.plot(p.expr, { xmin: -8, xmax: 8, n: 121, w: 172, h: 200 })
    assert.equal(r.ok, true, p.name + ' 采样失败：' + r.err)
    assert.ok(r.dots.length > 10, p.name + ' 只画出 ' + r.dots.length + ' 个点')
  }
})

section('坐标刻度')

test('niceTicks 取整刻度', () => {
  assert.deepEqual(P.niceTicks(0, 10, 5).slice(0, 3), [0, 2, 4])
  assert.ok(P.niceTicks(0, 1, 4).indexOf(0) >= 0)
  assert.ok(P.niceTicks(-1, 1, 4).indexOf(0) >= 0)
  const t = P.niceTicks(0, 100, 4)
  assert.ok(t[t.length - 1] <= 100 + 1e-9)
})

section('值表')

test('值表的行数与取值', () => {
  const t = P.table('x^2', { xmin: -2, xmax: 2, step: 1 })
  assert.equal(t.ok, true, t.err)
  assert.equal(t.rows.length, 5)
  assert.equal(t.rows[0].x, -2)
  assert.equal(t.rows[0].y, 4)
  assert.equal(t.rows[4].y, 4)
  assert.equal(t.rows[2].y, 0)
})

test('定义域外标记为取不到，而不是报错', () => {
  const t = P.table('sqrt(x)', { xmin: -2, xmax: 4, step: 1 })
  assert.equal(t.ok, true)
  assert.equal(t.rows[0].ok, false, 'x=−2 处应标 ok=false')
  assert.equal(t.rows[4].ok, true)
})

test('同时给出导数值（按函数传）', () => {
  const c = { f: null }
  const C2 = P.tableFn(function (x) { return x * x }, { xmin: 0, xmax: 3, step: 1, f2: function (x) { return 2 * x } })
  assert.equal(C2.ok, true)
  assert.equal(C2.rows[3].y, 9)
  assert.equal(C2.rows[3].d, 6)
})

test('非法表达式报错', () => {
  assert.equal(P.table('x^2+(', {}).ok, false)
})

test('columnBars：节点数不超过上限（真机 op 溢出会整页崩）', () => {
  const p = P.plot('x^2', { xmin: -10, xmax: 10, n: 401, w: 402, h: 300 })
  for (const maxCols of [8, 40, 68, 110]) {
    const bars = P.columnBars(p.dots, { w: 402, height: 300, nPoint: 401, maxCols: maxCols })
    assert.ok(bars.length <= maxCols, maxCols + ' 列上限却出 ' + bars.length + ' 条')
  }
})

test('columnBars：五条曲线一起画也压得住', () => {
  const p = P.plot('sin(x)', { xmin: -10, xmax: 10, n: 120, w: 402, h: 300 })
  const budget = 68
  let total = 0
  for (let i = 0; i < 5; i++) total += P.columnBars(p.dots, { w: 402, height: 300, nPoint: 120, maxCols: budget }).length
  assert.ok(total <= 560, '五条共 ' + total + ' 条，超过 560 的硬上限')
})

test('columnBars：关掉连线就是细点', () => {
  const p = P.plot('sin(x)', { xmin: -10, xmax: 10, n: 120, w: 402, h: 300 })
  // 不合并列（maxCols 够大）时，点阵模式每条只是个窄块，宽度 = 条宽
  const bars = P.columnBars(p.dots, { w: 402, height: 300, nPoint: 120, maxCols: 120, link: false })
  const wide = bars.filter(b => b.w > 6)
  assert.equal(bars.length, 120, '120 个采样列应出 120 条，实际 ' + bars.length)
  assert.equal(wide.length, 0, '点阵模式下不应该有宽条')
})

test('columnBars：极点不连通天柱', () => {
  const p = P.plot('1/x', { xmin: -5, xmax: 5, n: 201, w: 402, h: 300 })
  const bars = P.columnBars(p.dots, { w: 402, height: 300, nPoint: 201, maxCols: 96 })
  const tall = bars.filter(b => b.h > 300 * 0.5 + 2)
  assert.equal(tall.length, 0, '有 ' + tall.length + ' 条超过半屏，说明补桥没断开')
})

const failed = results.filter(r => !r.ok)
for (const r of results) console.log((r.ok ? '  ✓ ' : '  ✗ ') + r.name + (r.ok ? '' : '  -> ' + r.msg))
console.log('\n' + (results.length - failed.length) + '/' + results.length + ' 通过')
if (failed.length) process.exit(1)

// ---- 多曲线共用纵轴：niceRange 把并集向外取整 ----
{
  const a = P.niceRange(0, 3)
  assert.ok(a[0] <= 0 && a[1] >= 3, 'niceRange 必须包住原区间')
  assert.ok(isFinite(a[0]) && isFinite(a[1]), '取整结果是有限数')
  const b = P.niceRange(-0.4, 0.9)
  assert.ok(b[0] <= -0.4 && b[1] >= 0.9, '小跨度也要包住')
  const c = P.niceRange(-120, 340)
  assert.ok(c[0] <= -120 && c[1] >= 340, '大跨度也要包住')
  assert.ok(c[1] - c[0] <= (340 + 120) * 3, '取整不能离谱放大')
  const d = P.niceRange(5, 5)
  assert.ok(d[0] === 5 && d[1] === 5, '退化区间原样返回')
}
