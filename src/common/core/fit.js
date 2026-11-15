/**
 * 根据点求函数：最小二乘拟合。
 * 支持 一次 y=ax+b、二次 y=ax²+bx+c、指数 y=a·e^(bx)、幂 y=a·x^b。
 * 纯 JS，无 BigInt，真机 quickjs 可用。
 */

/** 解析 "(1,3)(2,5)(3,7)"，也吃 1,3;2,5 与空格/换行/中文标点 */
export function parsePoints(text) {
  const src = String(text == null ? '' : text)
    .replace(/；/g, ';').replace(/，/g, ',').replace(/\n/g, ';')
    .replace(/\)\s*\(/g, ');(')
    .replace(/\s+/g, ' ')
  const raw = src.split(';')
  const parts = []
  for (const chunk of raw) {
    // 同一段里用空格隔开的也算多个点：'1,3 2,5'
    for (const tok of chunk.split(' ')) {
      const t0 = tok.trim()
      if (t0.length) parts.push(t0)
    }
  }
  if (!parts.length) return { ok: false, err: '还没有输入点' }
  const pts = []
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i].replace(/[()]/g, '')
    const a = seg.split(',')
    if (a.length < 2) return { ok: false, err: '第 ' + (i + 1) + ' 个点要写成 x,y' }
    const x = parseFloat(a[0])
    const y = parseFloat(a[1])
    if (!isFinite(x) || !isFinite(y)) return { ok: false, err: '第 ' + (i + 1) + ' 个点不是数字' }
    pts.push({ x: x, y: y })
  }
  if (pts.length < 2) return { ok: false, err: '至少要两个点' }
  if (pts.length > 30) return { ok: false, err: '最多 30 个点' }
  return { ok: true, pts: pts }
}

/* 高斯消元解 n 元线性方程组（列主元），用于正规方程 */
function solveLinear(A, b) {
  const n = b.length
  const M = []
  for (let i = 0; i < n; i++) M.push(A[i].slice(0, n).concat([b[i]]))
  for (let col = 0; col < n; col++) {
    let piv = -1, best = 0
    for (let r = col; r < n; r++) {
      const v = Math.abs(M[r][col])
      if (v > best) { best = v; piv = r }
    }
    if (best < 1e-12) return null
    if (piv !== col) { const t = M[piv]; M[piv] = M[col]; M[col] = t }
    const p = M[col][col]
    for (let c = col; c <= n; c++) M[col][c] /= p
    for (let r = 0; r < n; r++) {
      if (r === col) continue
      const f = M[r][col]
      if (Math.abs(f) < 1e-12) continue
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c]
    }
  }
  const out = []
  for (let i = 0; i < n; i++) out.push(M[i][n])
  return out
}

/** 多项式最小二乘（deg 1 或 2）：返回系数从低次到高次 */
export function fitPoly(pts, deg) {
  const n = deg + 1
  const A = []
  const b = []
  for (let i = 0; i < n; i++) {
    const row = []
    for (let j = 0; j < n; j++) {
      let s = 0
      for (const p of pts) s += Math.pow(p.x, i + j)
      row.push(s)
    }
    A.push(row)
    let t = 0
    for (const p of pts) t += Math.pow(p.x, i) * p.y
    b.push(t)
  }
  const c = solveLinear(A, b)
  if (!c) return { ok: false, err: '这些点拟合不出来（x 值可能全相同）' }
  return { ok: true, coefs: c }
}

/** 指数拟合 y = a·e^(bx)：对 ln y 做一次拟合 */
export function fitExp(pts) {
  for (const p of pts) if (p.y <= 0) return { ok: false, err: '指数拟合要求所有 y > 0' }
  const lin = fitPoly(pts.map(p => ({ x: p.x, y: Math.log(p.y) })), 1)
  if (!lin.ok) return lin
  const b = lin.coefs[1]
  const a = Math.exp(lin.coefs[0])
  return { ok: true, a: a, b: b }
}

/** 幂函数拟合 y = a·x^b：对 ln x、ln y 做一次拟合 */
export function fitPower(pts) {
  for (const p of pts) if (p.x <= 0 || p.y <= 0) return { ok: false, err: '幂函数拟合要求所有 x、y > 0' }
  const lin = fitPoly(pts.map(p => ({ x: Math.log(p.x), y: Math.log(p.y) })), 1)
  if (!lin.ok) return lin
  const b = lin.coefs[1]
  const a = Math.exp(lin.coefs[0])
  return { ok: true, a: a, b: b }
}

/** 决定系数 R² */
export function r2(pts, f) {
  let ybar = 0
  for (const p of pts) ybar += p.y
  ybar /= pts.length
  let ssRes = 0, ssTot = 0
  for (const p of pts) {
    const e = p.y - f(p.x)
    ssRes += e * e
    const d = p.y - ybar
    ssTot += d * d
  }
  if (ssTot < 1e-12) return 1
  return 1 - ssRes / ssTot
}

const num = (v, d) => {
  const s = Math.abs(v) < 5e-7 ? '0' : String(Math.round(v * 1000) / 1000)
  return s
}

/** 系数 → 人看的式子（x 的一次项省略 1） */
export function equationText(kind, r) {
  if (kind === 'line') {
    const a = num(r.coefs[1]), b = num(r.coefs[0])
    let s = 'y = '
    if (Math.abs(r.coefs[1]) < 5e-7) return 'y = ' + b
    s += (a === '1' ? '' : (a === '-1' ? '−' : a)) + 'x'
    if (Math.abs(r.coefs[0]) >= 5e-7) s += (r.coefs[0] > 0 ? ' + ' : ' − ') + num(Math.abs(r.coefs[0]))
    return s
  }
  if (kind === 'quad') {
    const a = num(r.coefs[2]), b = num(r.coefs[1]), c = num(r.coefs[0])
    if (Math.abs(r.coefs[2]) < 5e-7) {
      // 二次项为 0：按直线写法显示，避免出现 "0x²"
      if (Math.abs(r.coefs[1]) < 5e-7) return 'y = ' + c
      let t = 'y = ' + (b === '1' ? '' : (b === '-1' ? '−' : b)) + 'x'
      if (Math.abs(r.coefs[0]) >= 5e-7) t += (r.coefs[0] > 0 ? ' + ' : ' − ') + num(Math.abs(r.coefs[0]))
      return t
    }
    let s = 'y = ' + (a === '1' ? '' : (a === '-1' ? '−' : a)) + 'x²'
    if (Math.abs(r.coefs[1]) >= 5e-7) s += (r.coefs[1] > 0 ? ' + ' : ' − ') + (Math.abs(r.coefs[1]) === 1 ? '' : num(Math.abs(r.coefs[1]))) + 'x'
    if (Math.abs(r.coefs[0]) >= 5e-7) s += (r.coefs[0] > 0 ? ' + ' : ' − ') + num(Math.abs(r.coefs[0]))
    return s
  }
  if (kind === 'exp') return 'y = ' + num(r.a) + '·e^(' + num(r.b) + 'x)'
  if (kind === 'power') {
    // 简单的整数次幂用上标显示，其它保留 ^ 写法
    const b = r.b
    const sup = Math.abs(b - 2) < 1e-9 ? '²' : (Math.abs(b - 3) < 1e-9 ? '³' : null)
    return 'y = ' + num(r.a) + '·x' + (sup || ('^' + num(b)))
  }
  return ''
}

/** 系数 → 可画图的表达式（Plot 页能直接吃的写法） */
export function equationExpr(kind, r) {
  if (kind === 'line') return num(r.coefs[1]) + '*x+' + num(r.coefs[0])
  if (kind === 'quad') return num(r.coefs[2]) + '*x^2+' + num(r.coefs[1]) + '*x+' + num(r.coefs[0])
  if (kind === 'exp') return num(r.a) + '*e^(' + num(r.b) + '*x)'
  if (kind === 'power') return num(r.a) + '*x^' + num(r.b)
  return ''
}

/** 一条龙：给文本 + 模型，返回 { ok, kind, text, expr, r2, coefs } */
export function fitPoints(text, kind) {
  const p = parsePoints(text)
  if (!p.ok) return { ok: false, err: p.err }
  const pts = p.pts
  let r = null
  if (kind === 'line') r = fitPoly(pts, 1)
  else if (kind === 'quad') {
    if (pts.length < 3) return { ok: false, err: '二次拟合至少要 3 个点' }
    r = fitPoly(pts, 2)
  } else if (kind === 'exp') r = fitExp(pts)
  else if (kind === 'power') r = fitPower(pts)
  else return { ok: false, err: '不认识的模型' }
  if (!r.ok) return { ok: false, err: r.err }

  let f
  if (kind === 'line') f = (x) => r.coefs[1] * x + r.coefs[0]
  else if (kind === 'quad') f = (x) => r.coefs[2] * x * x + r.coefs[1] * x + r.coefs[0]
  else if (kind === 'exp') f = (x) => r.a * Math.exp(r.b * x)
  else f = (x) => r.a * Math.pow(x, r.b)

  let note = ''
  if (kind === 'quad' && Math.abs(r.coefs[2]) < 5e-7) {
    note = '这几个点在一条直线上，二次项系数为 0 —— 等价于一次函数'
  } else if (kind === 'quad' && Math.abs(r.coefs[1]) < 5e-7 && Math.abs(r.coefs[0]) < 5e-7) {
    note = '二次项之外没别的项，抛物线顶点就在原点'
  } else if (kind === 'line' && Math.abs(r.coefs[1]) < 5e-7) {
    note = '这几个点的 x 几乎不变，拟合出的是一条水平线'
  }

  return {
    ok: true,
    kind: kind,
    n: pts.length,
    note: note,
    text: equationText(kind, r),
    expr: equationExpr(kind, r),
    r2: r2(pts, f),
    coefs: r.coefs || [r.a, r.b]
  }
}
