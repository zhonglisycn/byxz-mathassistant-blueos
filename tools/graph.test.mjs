import {
  presets, makeCurve, sampleCurve, autoY, niceRange, niceTicks, tickStep,
  makeView, zoomView, panView, formatTick, probe
} from './core/graph.js'

let pass = 0, fail = 0
function ok(name, cond, extra) {
  if (cond) { pass++; return }
  fail++
  console.log('  ✗ ' + name + (extra === undefined ? '' : '  → ' + extra))
}
function near(a, b, tol) { return Math.abs(a - b) <= (tol === undefined ? 1e-9 : tol) }

/* ---------- 编译 ---------- */
{
  const c = makeCurve('sin(x)')
  ok('编译 sin(x)', c.ok && near(c.f(Math.PI / 2), 1, 1e-12))
  const bad = makeCurve('sin(')
  ok('语法错误带信息', !bad.ok && typeof bad.err === 'string' && bad.err.length > 0, bad.err)
  const empty = makeCurve('  ')
  ok('空表达式', !empty.ok)
  const c2 = makeCurve('1/x')
  ok('定义域外返回 NaN', isNaN(c2.f(0)))
  // 只解析一次：同一闭包连算 100 点不重新分词（用大表达式也能秒回）
  const heavy = makeCurve('(x^2+1)/(x+2)+sin(x)*cos(x)-sqrt(abs(x))')
  const t0 = Date.now()
  for (let i = 0; i < 400; i++) heavy.f(i / 40)
  ok('400 点求值 < 60ms', Date.now() - t0 < 60, (Date.now() - t0) + 'ms')
}

/* ---------- 采样与分段 ---------- */
{
  const view = makeView({ xmin: -10, xmax: 10, ymin: -10, ymax: 10, box: { x: 0, y: 0, w: 400, h: 240 } })
  const segs = sampleCurve(makeCurve('sin(x)'), view, 201)
  ok('sin 单段', segs.length === 1, segs.length)
  ok('sin 点数', segs[0].length === 201, segs[0].length)
  // 1/x 在 0 处断开：左右各一段，且没有跨 0 的连线
  const hyp = sampleCurve(makeCurve('1/x'), view, 201)
  ok('1/x 分两段', hyp.length === 2, hyp.length)
  let cross = false
  for (let i = 0; i < hyp.length; i++) {
    for (let j = 1; j < hyp[i].length; j++) {
      if (hyp[i][j - 1].x < 0 && hyp[i][j].x > 0) cross = true
    }
  }
  ok('1/x 不跨 0 连线', !cross)
  // 全集 NaN 时没有分段
  ok('无定义函数无分段', sampleCurve(makeCurve('sqrt(-1-x^2)'), view, 101).length === 0)
  // 点数上下限被夹住
  ok('n 下限 21', sampleCurve(makeCurve('x'), view, 5)[0].length === 21)
  ok('n 上限 401', sampleCurve(makeCurve('x'), view, 9999)[0].length === 401)
}

/* ---------- 自适应纵轴 ---------- */
{
  const view = makeView({ xmin: -5, xmax: 5, ymin: -100, ymax: 100, box: { x: 0, y: 0, w: 400, h: 240 } })
  const r = autoY([makeCurve('x^2')], view, 101)
  ok('x² 纵轴含 0', r && r.lo <= 0 && r.hi > 0, JSON.stringify(r))
  ok('x² 纵轴上界在 25 附近', r && r.hi >= 25 && r.hi <= 90, r && r.hi)
  // 两条曲线共用一个纵轴：3x² 的峰值应把 2x² 包住
  const both = autoY([makeCurve('2*x^2'), makeCurve('3*x^2')], view, 101)
  const only2 = autoY([makeCurve('2*x^2')], view, 101)
  ok('共用纵轴取并集', both && only2 && both.hi >= only2.hi, (both && both.hi) + ' vs ' + (only2 && only2.hi))
  // tan 的渐近线被分位数裁掉，不会把纵轴拉到 1e3
  const vt = makeView({ xmin: -10, xmax: 10, ymin: -1, ymax: 1, box: { x: 0, y: 0, w: 400, h: 240 } })
  const rt = autoY([makeCurve('tan(x)')], vt, 201)
  ok('tan 纵轴有界', rt && Math.abs(rt.hi) < 100, rt && rt.hi)
  ok('空输入返回 null', autoY([], vt, 51) === null)
}

/* ---------- 刻度 ---------- */
{
  ok('tickStep 量级', near(tickStep(0, 10, 5), 2))
  ok('tickStep 小数', near(tickStep(-1, 1, 4), 0.5))
  const t = niceTicks(-10, 10, 5)
  ok('刻度含 0', t.indexOf(0) >= 0, t.join(','))
  ok('刻度步长一致', t.length > 1 && near(t[1] - t[0], t[t.length - 1] - t[t.length - 2], 1e-9))
  ok('刻度数量合理', t.length >= 4 && t.length <= 12, t.length)
  ok('formatTick 整数', formatTick(1000, 1000) === '1000', formatTick(1000, 1000));
  ok('formatTick 万级', formatTick(10000, 1000) === '10k', formatTick(10000, 1000))
  ok('formatTick 小数', formatTick(0.5, 0.5) === '0.5', formatTick(0.5, 0.5))
  ok('formatTick 0', formatTick(0, 1) === '0')
  ok('formatTick 百万', formatTick(2000000, 1000000) === '2M', formatTick(2000000, 1000000))
}

/* ---------- 视窗与坐标映射 ---------- */
{
  const v = makeView({ xmin: -10, xmax: 10, ymin: -5, ymax: 5, box: { x: 20, y: 10, w: 400, h: 240 } })
  ok('toX 左端', near(v.toX(-10), 20))
  ok('toX 右端', near(v.toX(10), 420))
  ok('toX 中点', near(v.toX(0), 220))
  ok('toY 上端', near(v.toY(5), 10))
  ok('toY 下端', near(v.toY(-5), 250))
  ok('toY 零点', near(v.toY(0), 130))
  ok('fromX 往返', near(v.fromX(v.toX(3.5)), 3.5, 1e-9))
  ok('fromY 往返', near(v.fromY(v.toY(-2.5)), -2.5, 1e-9))
  // 退化的区间（xmin === xmax）不能除零
  const d = makeView({ xmin: 3, xmax: 3, ymin: 1, ymax: 1, box: { x: 0, y: 0, w: 100, h: 100 } })
  ok('退化区间可用', isFinite(d.toX(3)) && isFinite(d.toY(1)))
}

/* ---------- 缩放与平移 ---------- */
{
  const v = makeView({ xmin: -10, xmax: 10, ymin: -10, ymax: 10, box: { x: 0, y: 0, w: 400, h: 240 } })
  const z = zoomView(v, 2)
  ok('放大后区间减半', near(z.xmax - z.xmin, 10) && near(z.ymax - z.ymin, 10))
  ok('放大围绕中心', near((z.xmin + z.xmax) / 2, 0))
  const back = zoomView(z, 0.5)
  ok('缩小回原区间', near(back.xmax - back.xmin, 20))
  ok('极限缩放被夹住', zoomView(v, 1e9).xmin === v.xmin)
  const p = panView(v, 40, 0)
  ok('平移 40px = 2 单位', near(p.xmin, -12) && near(p.xmax, 8), p.xmin + ',' + p.xmax)
  const py = panView(v, 0, 24)
  ok('竖直平移方向正确', near(py.ymin, -8), py.ymin)
}

/* ---------- 取点读数 ---------- */
{
  const c = makeCurve('x^2')
  const p = probe(c, 3)
  ok('取点 y', near(p.y, 9))
  ok('取点导数', near(p.d, 6, 1e-3), p.d)
  const bad = probe(makeCurve('sqrt(x)'), -1)
  ok('取点定义域外 y 为 NaN', isNaN(bad.y))
  ok('没编译成功时也不抛', isNaN(probe({ ok: false }, 1).y))
}

/* ---------- 预设 ---------- */
{
  const ps = presets()
  ok('预设数量', ps.length >= 10, ps.length)
  let allOk = true
  for (let i = 0; i < ps.length; i++) if (!makeCurve(ps[i].expr).ok) allOk = false
  ok('预设全部可编译', allOk)
}

console.log('graph: ' + pass + ' passed, ' + fail + ' failed')
if (fail) process.exit(1)
