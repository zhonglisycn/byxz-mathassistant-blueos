/**
 * 函数图像内核（纯计算，不碰渲染）
 *
 * 职责边界
 *   表达式解析/求值 → calc.js 的 compile()（解析一次，按点求值）
 *   本文件只做几何：视窗映射、采样分段、自适应纵轴、刻度、缩放平移
 *   画布绘制 → 页面里用 canvas 的 2d context 直接画
 *
 * 为什么分段：1/x、tan(x) 这类在区间内有断点，逐点连线会画出竖直长条。
 * 判定规则：相邻两点的斜率超过阈值（相对半屏高）就断开，见 SEG_JUMP。
 */

import { compile } from './calc.js'

/** 相邻点斜率超过这个倍数（相对可视高度）就当断点 */
const SEG_JUMP = 6

function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d }

/** 常用函数预设（画图页的「函数」按钮循环用） */
export function presets() {
  return [
    { name: 'y = x', expr: 'x' },
    { name: 'y = x²', expr: 'x^2' },
    { name: 'y = x³', expr: 'x^3' },
    { name: 'y = |x|', expr: 'abs(x)' },
    { name: 'y = √x', expr: 'sqrt(x)' },
    { name: 'y = 1/x', expr: '1/x' },
    { name: 'y = sin x', expr: 'sin(x)' },
    { name: 'y = cos x', expr: 'cos(x)' },
    { name: 'y = tan x', expr: 'tan(x)' },
    { name: 'y = ln x', expr: 'ln(x)' },
    { name: 'y = eˣ', expr: 'exp(x)' },
    { name: 'y = x²−2x−3', expr: 'x^2-2x-3' }
  ]
}

/**
 * 编译一条曲线：{ ok, f, err, src }
 * f(x) 出错（定义域外/除零/溢出）返回 NaN，由采样阶段当作断点。
 */
export function makeCurve(src) {
  const s = String(src == null ? '' : src).trim()
  if (!s) return { ok: false, err: '还没有输入函数', src: s }
  const c = compile(s)
  if (!c.ok) return { ok: false, err: c.err, src: s }
  return { ok: true, f: c.f, src: s }
}

/**
 * 采样：返回分段数组 [[{x,y},...], ...]，NaN 处断开。
 * n 控制横向分辨率（21~401）；view 用来做断点判定与裁剪。
 */
export function sampleCurve(curve, view, n) {
  const f = curve && curve.f
  if (!f) return []
  const n2 = Math.max(21, Math.min(401, Math.round(num(n, 201))))
  const xmin = view.xmin, xmax = view.xmax
  const segs = []
  let cur = []
  const spanY = Math.abs(view.ymax - view.ymin) || 1
  const stepX = (xmax - xmin) / (n2 - 1)
  let last = null
  for (let i = 0; i < n2; i++) {
    const x = xmin + stepX * i
    const y = f(x)
    const ok = isFinite(y) && Math.abs(y) <= 1e12
    if (!ok) {
      if (cur.length > 1) segs.push(cur)
      cur = []
      last = null
      continue
    }
    // 断点：定义域内的跳变（tan 的渐近线、floor 的台阶）不连线
    if (last !== null && Math.abs(y - last) > spanY * SEG_JUMP) {
      if (cur.length > 1) segs.push(cur)
      cur = []
    }
    cur.push({ x: x, y: y })
    last = y
  }
  if (cur.length > 1) segs.push(cur)
  return segs
}

/** 取一组分段里所有有效 y 值 */
function collectY(segs) {
  const ys = []
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i]
    for (let j = 0; j < s.length; j++) ys.push(s[j].y)
  }
  return ys
}

/**
 * 自适应纵轴：先取全体 y 的分位数（默认裁掉两端各 3%），
 * 再按 niceRange 收成好读的刻度边界。
 * 多曲线时传 curves 数组，让它们共用同一纵轴（否则 2x² 与 3x² 长得一样）。
 */
export function autoY(curves, view, n, opts) {
  const o = opts || {}
  const trim = typeof o.trim === 'number' ? o.trim : 0.03
  let ys = []
  for (let i = 0; i < curves.length; i++) {
    ys = ys.concat(collectY(sampleCurve(curves[i], view, n)))
  }
  if (!ys.length) return null
  ys.sort(function (a, b) { return a - b })
  let lo = 0, hi = ys.length - 1
  if (ys.length >= 20) {
    lo = Math.floor(ys.length * trim)
    hi = Math.ceil(ys.length * (1 - trim)) - 1
  }
  let ymin = ys[lo], ymax = ys[hi]
  if (!(ymax > ymin)) {
    const c = (ymax + ymin) / 2
    const pad = Math.abs(c) > 1e-9 ? Math.abs(c) * 0.5 : 1
    ymin = c - pad
    ymax = c + pad
  }
  // 多留 8% 余量，曲线不贴边
  const pad2 = (ymax - ymin) * 0.08
  return niceRange(ymin - pad2, ymax + pad2)
}

/** 把任意区间收成「好看」的边界：整数/半整数优先，含 0 时尽量跨 0 */
export function niceRange(lo, hi) {
  if (!isFinite(lo) || !isFinite(hi) || hi <= lo) return { lo: -1, hi: 1 }
  const span = hi - lo
  const step = tickStep(lo, hi, 5)
  let a = Math.floor(lo / step) * step
  let b = Math.ceil(hi / step) * step
  if (a === b) b = a + step
  // 跨 0 的曲线让 0 落在网格上更好读
  if (lo < 0 && hi > 0 && Math.abs(a) < step * 0.01) a = 0
  if (lo < 0 && hi > 0 && Math.abs(b) < step * 0.01) b = 0
  return { lo: a, hi: b, step: step * (span / (b - a) || 1) }
}

/** 1/2/5×10^k 步长 */
export function tickStep(lo, hi, want) {
  const span = Math.abs(hi - lo) || 1
  const raw = span / Math.max(2, want || 5)
  const mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10))
  const norm = raw / mag
  let step = mag
  if (norm > 5) step = mag * 10
  else if (norm > 2) step = mag * 5
  else if (norm > 1) step = mag * 2
  return step
}

/** 刻度数组（含首尾对齐到 step 的整数倍） */
export function niceTicks(lo, hi, count) {
  const step = tickStep(lo, hi, count)
  const out = []
  const start = Math.ceil(lo / step) * step
  for (let v = start, guard = 0; v <= hi + step * 1e-6 && guard < 40; v += step, guard++) {
    out.push(Math.abs(v) < step * 1e-6 ? 0 : v)
  }
  if (!out.length) out.push(lo, hi)
  return out
}

/**
 * 视窗：把世界坐标映射到画布像素。
 * box 是画布内的绘图区（{x,y,w,h}），已经扣掉左边距与刻度文字空间。
 */
export function makeView(o) {
  const xmin = num(o.xmin, -10)
  const xmax = num(o.xmax, 10)
  const ymin = num(o.ymin, -10)
  const ymax = num(o.ymax, 10)
  const b0 = o.box || {}
  const box = { x: num(b0.x, 0), y: num(b0.y, 0), w: num(b0.w, 400) || 400, h: num(b0.h, 240) || 240 }
  const v = {
    xmin: xmin, xmax: xmax === xmin ? xmin + 1 : xmax,
    ymin: ymin, ymax: ymax === ymin ? ymin + 1 : ymax,
    box: box
  }
  v.toX = function (x) { return box.x + (x - v.xmin) / (v.xmax - v.xmin) * box.w }
  v.toY = function (y) { return box.y + (v.ymax - y) / (v.ymax - v.ymin) * box.h }
  v.fromX = function (px) { return v.xmin + (px - box.x) / box.w * (v.xmax - v.xmin) }
  v.fromY = function (py) { return v.ymax - (py - box.y) / box.h * (v.ymax - v.ymin) }
  return v
}

/** 以视窗中心缩放（factor > 1 放大），两轴一起缩，保持形状 */
export function zoomView(view, factor, cx, cy) {
  const f = num(factor, 1)
  if (!(f > 0)) return view
  const mx = typeof cx === 'number' ? cx : (view.xmin + view.xmax) / 2
  const my = typeof cy === 'number' ? cy : (view.ymin + view.ymax) / 2
  const halfW = (view.xmax - view.xmin) / 2 / f
  const halfH = (view.ymax - view.ymin) / 2 / f
  if (halfW < 1e-4 || halfH < 1e-4) return view        // 别缩到看不见
  if (halfW > 1e6 || halfH > 1e6) return view
  return {
    xmin: mx - halfW, xmax: mx + halfW,
    ymin: my - halfH, ymax: my + halfH
  }
}

/** 平移：dx/dy 是像素位移，按比例换回世界坐标 */
export function panView(view, dxPx, dyPx) {
  const bx = view.box || { w: 400, h: 240 }
  const wx = (num(dxPx, 0) / bx.w) * (view.xmax - view.xmin)
  const wy = (num(dyPx, 0) / bx.h) * (view.ymax - view.ymin)
  return {
    xmin: view.xmin - wx, xmax: view.xmax - wx,
    ymin: view.ymin + wy, ymax: view.ymax + wy
  }
}

/** 归一化视窗（保存/恢复用）：{ xmin, xmax, ymin, ymax } */
export function viewOf(view) {
  return { xmin: view.xmin, xmax: view.xmax, ymin: view.ymin, ymax: view.ymax }
}

/** 刻度文字：去掉多余小数，千位以上用 k / M */
export function formatTick(v, step) {
  if (!isFinite(v)) return ''
  if (Math.abs(v) < 1e-9) return '0'
  const a = Math.abs(v)
  if (a >= 1e6) return (v / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M'
  if (a >= 1e4) return (v / 1e3).toFixed(a >= 1e5 ? 0 : 1).replace(/\.0$/, '') + 'k'
  const s = typeof step === 'number' && step > 0 ? step : 1
  const dec = s >= 1 ? 0 : Math.min(4, Math.ceil(-Math.log(s) / Math.LN10))
  return String(parseFloat(v.toFixed(dec)))
}

/**
 * 点选读数：给定世界 x，返回该曲线在此处的 y 与导数（数值微分）。
 * 页面「取点」用它，读数和画图用同一套求值，不会对不上。
 */
export function probe(curve, x, h) {
  const f = curve && curve.f
  if (!f) return { x: x, y: NaN, d: NaN }
  const y = f(x)
  const step = num(h, 1e-4 * Math.max(1, Math.abs(x)))
  const y1 = f(x + step), y0 = f(x - step)
  let d = NaN
  if (isFinite(y1) && isFinite(y0)) d = (y1 - y0) / (2 * step)
  return { x: x, y: isFinite(y) ? y : NaN, d: d }
}

/* ------------------------------------------------------------------ */
/* 与旧版 plot.js 兼容的 API（页面不需要改调用方式）                    */
/* ------------------------------------------------------------------ */

/** 采样并按像素映射；超视窗与定义域外的点丢弃（渐近线因此自然断开） */
export function toPixels(pts, box, r) {
  const w = num(box && box.w, 100), h = num(box && box.h, 100)
  const xmin = num(r && r.xmin, -10), xmax = num(r && r.xmax, 10)
  const ymin = num(r && r.ymin, -1), ymax = num(r && r.ymax, 1)
  const sx = (xmax - xmin) !== 0 ? w / (xmax - xmin) : 1
  const sy = (ymax - ymin) !== 0 ? h / (ymax - ymin) : 1
  const dots = []
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]
    if (!isFinite(p.x) || !isFinite(p.y)) continue
    if (p.y < ymin || p.y > ymax) continue
    if (p.x < xmin || p.x > xmax) continue
    dots.push({
      px: Math.round((p.x - xmin) * sx),
      py: Math.round(h - (p.y - ymin) * sy)
    })
  }
  let ay = null, ax = null
  if (ymin <= 0 && 0 <= ymax) ay = Math.round(h - (0 - ymin) * sy)
  if (xmin <= 0 && 0 <= xmax) ax = Math.round((0 - xmin) * sx)
  return { dots: dots, ax: ax, ay: ay, w: w, h: h }
}

/** 稳健 y 范围（按分位数裁两端极值） */
export function robustRange(pts, opts) {
  const o = opts || {}
  const trim = typeof o.trim === 'number' ? o.trim : 0.03
  const ys = []
  for (let i = 0; i < pts.length; i++) if (isFinite(pts[i].y)) ys.push(pts[i].y)
  if (!ys.length) return { ymin: -1, ymax: 1 }
  ys.sort(function (a, b) { return a - b })
  const k = Math.floor(ys.length * trim)
  let lo = ys[Math.min(k, ys.length - 1)]
  let hi = ys[Math.max(0, ys.length - 1 - k)]
  if (!(hi > lo)) {
    const c = ys[Math.floor(ys.length / 2)]
    lo = c - 1
    hi = c + 1
  }
  const pad = (hi - lo) * 0.08
  return { ymin: lo - pad, ymax: hi + pad }
}

/** 直接给函数采样并映射（导函数只有闭包，没有字符串） */
export function plotFn(f, opts) {
  const o = opts || {}
  const xmin = num(o.xmin, -10)
  const xmax = num(o.xmax, 10)
  const n = Math.max(21, Math.min(401, Math.round(num(o.n, 121))))
  const pts = []
  let good = 0
  for (let i = 0; i < n; i++) {
    const x = xmin + (xmax - xmin) * i / (n - 1)
    const y = f(x)
    if (isFinite(y)) good++
    pts.push({ x: x, y: y })
  }
  if (!good) return { ok: false, err: '这段区间内函数没有取值', dots: [], xmin: xmin, xmax: xmax }
  const yminO = Number(o.ymin), ymaxO = Number(o.ymax)
  const manualY = isFinite(yminO) && isFinite(ymaxO) && ymaxO - yminO > 1e-9
  const range = manualY ? { ymin: yminO, ymax: ymaxO } : robustRange(pts, o)
  const px = toPixels(pts, { w: num(o.w, 172), h: num(o.h, 200) }, {
    xmin: xmin, xmax: xmax, ymin: range.ymin, ymax: range.ymax
  })
  return {
    ok: true,
    dots: px.dots, ax: px.ax, ay: px.ay,
    xmin: xmin, xmax: xmax, ymin: range.ymin, ymax: range.ymax,
    sampled: pts.length, drawn: px.dots.length
  }
}

/** 采样 + 映射一条龙 */
export function plot(expr, opts) {
  const c = compile(expr)
  if (!c.ok) return { ok: false, err: c.err, dots: [], expr: expr }
  const r = plotFn(c.f, opts)
  r.expr = expr
  return r
}

/** 按函数取值表（f2 可选，用来一并给出导数值） */
export function tableFn(f, opts) {
  const o = opts || {}
  const xmin = num(o.xmin, -5)
  const xmax = num(o.xmax, 5)
  const step = Math.abs(num(o.step, 1)) || 1
  const maxRows = Math.max(2, Math.min(80, Math.round(o.maxRows || 40)))
  const f2 = o.f2 || null
  const rows = []
  const n = Math.min(maxRows, Math.floor((xmax - xmin) / step + 1e-9) + 1)
  for (let i = 0; i < n; i++) {
    const x = xmin + i * step
    const y = f(x)
    const d = f2 ? f2(x) : NaN
    rows.push({
      x: Math.round(x * 1e6) / 1e6,
      y: y, ok: isFinite(y),
      d: d, dok: isFinite(d)
    })
  }
  if (!rows.length) return { ok: false, err: '区间太窄，取不到点', rows: [] }
  return { ok: true, rows: rows, step: step }
}

/** 值表：按表达式 */
export function table(expr, opts) {
  const c = compile(expr)
  if (!c.ok) return { ok: false, err: c.err, rows: [] }
  return tableFn(c.f, opts)
}
