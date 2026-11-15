/**
 * 代数内核（v2.11.0）
 *
 * Maple Calculator 那套「输入一个式子，选一个动作」的最小落地：
 *   求值 / 化简 / 展开 / 因式分解 / 解方程 / 求导 / 极限
 *
 * 只做初等代数与初等函数，不做符号积分、不做多变量化简——
 * 遇到做不了的会抛中文错误，而不是给一个错的答案。
 */

import { parseExpr, evalAst } from './calc.js'

const MAX_DEG = 12
const MAX_TERMS = 400

/* ------------------------------------------------------------------ */
/* 语法树 -> 文本                                                      */
/* ------------------------------------------------------------------ */

const PREC = { '+': 1, '-': 1, '*': 2, '/': 2, 'neg': 3, '^': 4, 'atom': 5 }

function precOf(n) {
  if (!n) return PREC.atom
  if (n.t === 'num' || n.t === 'var' || n.t === 'call') return PREC.atom
  if (n.t === 'neg') return PREC.neg
  return PREC[n.t] || PREC.atom
}

function wrap(n, min) {
  const s = toStr(n)
  return precOf(n) < min ? '(' + s + ')' : s
}

/** 把语法树还原成可再解析的文本（乘号显式写出，幂用 ^） */
export function toStr(n) {
  if (!n) return ''
  switch (n.t) {
    case 'num': return numText(n.v)
    case 'var': return n.v
    case 'imag': return 'i'
    case 'neg': return '-' + wrap(n.a, PREC.neg)
    case '+': return wrap(n.a, PREC['+']) + ' + ' + wrap(n.b, PREC['+'] + 1)
    case '-': return wrap(n.a, PREC['+']) + ' - ' + wrap(n.b, PREC['+'] + 1)
    case '*': return wrap(n.a, PREC['*']) + '*' + wrap(n.b, PREC['*'])
    case '/': return wrap(n.a, PREC['*']) + '/' + wrap(n.b, PREC['*'] + 1)
    case '^': return wrap(n.a, PREC.atom) + '^' + wrap(n.b, PREC['^'] + 1)
    case 'fact': return wrap(n.a, PREC.atom) + '!'
    case 'call': return n.v + '(' + n.args.map(a => toStr(a)).join(', ') + ')'
    case 'arrow': return '(' + toStr(n.a) + '→' + toStr(n.b) + ')'
  }
  return '?'
}

function numText(v) {
  if (typeof v !== 'number' || !isFinite(v)) return String(v)
  if (Number.isInteger(v)) return String(v)
  return String(Math.round(v * 1e12) / 1e12)
}

/* ------------------------------------------------------------------ */
/* 常数折叠 / 展开                                                     */
/* ------------------------------------------------------------------ */

function isNum(n) { return n && n.t === 'num' }
function num(v) { return { t: 'num', v: v, raw: String(v) } }

function freeOf(n, v) {
  if (!n) return true
  switch (n.t) {
    case 'num': case 'imag': return true
    case 'var': return n.v !== v
    case 'neg': case 'fact': return freeOf(n.a, v)
    case 'call': return n.args.every(a => freeOf(a, v))
    case 'arrow': return freeOf(n.a, v) && freeOf(n.b, v)
    default: return freeOf(n.a, v) && freeOf(n.b, v)
  }
}

/** 只是把能算的常数算掉，不做代数化简 */
export function fold(n, v) {
  if (!n) return n
  switch (n.t) {
    case 'num': case 'var': case 'imag': return n
    case 'neg': {
      const a = fold(n.a, v)
      return isNum(a) ? num(-a.v) : { t: 'neg', a: a }
    }
    case 'fact': {
      const a = fold(n.a, v)
      return isNum(a) ? num(factInt(a.v)) : { t: 'fact', a: a }
    }
    case 'call': {
      const args = n.args.map(a => fold(a, v))
      if (args.every(isNum)) {
        try {
          const r = evalAst({ t: 'call', v: n.v, args: args }, {})
          if (typeof r === 'number' && isFinite(r)) return num(r)
        } catch (e) { /* 留给外层报错 */ }
      }
      return { t: 'call', v: n.v, args: args }
    }
  }
  const a = fold(n.a, v), b = fold(n.b, v)
  if (isNum(a) && isNum(b)) {
    try {
      const r = evalAst({ t: n.t, a: a, b: b }, {})
      if (typeof r === 'number' && isFinite(r)) return num(r)
    } catch (e) { /* 保持符号形式 */ }
  }
  if (n.t === '^' && isNum(b) && b.v === 1) return a
  if (n.t === '^' && isNum(b) && b.v === 0) return num(1)
  if (n.t === '*' && isNum(b) && b.v === 1) return a
  if (n.t === '*' && isNum(a) && a.v === 1) return b
  if (n.t === '*' && isNum(b) && b.v === 0) return num(0)
  if (n.t === '*' && isNum(a) && a.v === 0) return num(0)
  if (n.t === '+' && isNum(b) && b.v === 0) return a
  if (n.t === '+' && isNum(a) && a.v === 0) return b
  if (n.t === '-' && isNum(b) && b.v === 0) return a
  return { t: n.t, a: a, b: b }
}

function factInt(v) {
  if (!Number.isInteger(v) || v < 0 || v > 20) throw new Error('阶乘只支持 0~20 的整数')
  let r = 1
  for (let i = 2; i <= v; i++) r *= i
  return r
}

/** 展开：乘法分配到加法上、整数次幂按二项式/重复相乘摊开 */
export function expand(n, v) {
  const e = expand1(n, v, 0)
  return fold(e, v)
}

function addLike(t, a, b) {
  if (t === '+') return { t: '+', a: a, b: b }
  if (t === '-') return { t: '-', a: a, b: b }
  return null
}

function expand1(n, v, depth) {
  if (!n) return n
  if (depth > 64) throw new Error('式子太复杂，展开不动')
  switch (n.t) {
    case 'num': case 'var': case 'imag': return n
    case 'neg': return { t: 'neg', a: expand1(n.a, v, depth + 1) }
    case '+': case '-':
      return addLike(n.t, expand1(n.a, v, depth + 1), expand1(n.b, v, depth + 1))
    case '*': {
      const a = expand1(n.a, v, depth + 1), b = expand1(n.b, v, depth + 1)
      if (a.t === '+' || a.t === '-') {
        const s = a.t === '+' ? '+' : '-'
        return { t: s, a: expand1({ t: '*', a: a.a, b: b }, v, depth + 1), b: expand1({ t: '*', a: a.b, b: b }, v, depth + 1) }
      }
      if (b.t === '+' || b.t === '-') {
        const s = b.t === '+' ? '+' : '-'
        return { t: s, a: expand1({ t: '*', a: a, b: b.a }, v, depth + 1), b: expand1({ t: '*', a: a, b: b.b }, v, depth + 1) }
      }
      // 负数提出来，避免 -(a+b) 卡在乘法里
      if (a.t === 'neg') return expand1({ t: 'neg', a: { t: '*', a: a.a, b: b } }, v, depth + 1)
      if (b.t === 'neg') return expand1({ t: 'neg', a: { t: '*', a: a, b: b.a } }, v, depth + 1)
      return { t: '*', a: a, b: b }
    }
    case '^': {
      const a = expand1(n.a, v, depth + 1), b = expand1(n.b, v, depth + 1)
      if (!isNum(b) || !Number.isInteger(b.v)) return { t: '^', a: a, b: b }
      if (b.v < 0) throw new Error('展开不支持负指数')
      if (b.v === 0) return num(1)
      if (b.v === 1) return a
      if (b.v > MAX_DEG) throw new Error('指数最大支持 ' + MAX_DEG)
      if (a.t === 'num') return num(Math.pow(a.v, b.v))
      if (a.t === '*' || a.t === '/') {
        // (uv)^n = u^n v^n，只在能化简时用，避免把式子越展越大
        if (a.t === '*') return expand1({ t: '*', a: { t: '^', a: a.a, b: b }, b: { t: '^', a: a.b, b: b } }, v, depth + 1)
      }
      // (a+b)^n -> 连乘 n 次（n<=12 时项数可控）
      if (a.t === '+' || a.t === '-') {
        let acc = a
        for (let i = 1; i < b.v; i++) acc = { t: '*', a: acc, b: a }
        return expand1(acc, v, depth + 1)
      }
      return { t: '^', a: a, b: b }
    }
    case 'fact': return { t: 'fact', a: expand1(n.a, v, depth + 1) }
    case 'call': return { t: 'call', v: n.v, args: n.args.map(x => expand1(x, v, depth + 1)) }
  }
  return n
}

/* ------------------------------------------------------------------ */
/* 多项式：系数提取 / 因式分解 / 解方程                                */
/* ------------------------------------------------------------------ */

/** 把（已展开的）式子按 v 收成系数数组，低次在前；非多项式返回 null */
export function polyCoefs(n, v) {
  const p = toPolyMap(expand(n, v), v)
  if (!p) return null
  let deg = 0
  p.forEach((_, k) => { if (k > deg) deg = k })
  if (deg > MAX_DEG) throw new Error('次数太高（最多 ' + MAX_DEG + ' 次）')
  const out = []
  for (let i = 0; i <= deg; i++) out.push(p.get(i) || 0)
  while (out.length > 1 && Math.abs(out[out.length - 1]) < 1e-12) out.pop()
  return out
}

function toPolyMap(n, v) {
  if (!n) return null
  switch (n.t) {
    case 'num': return new Map([[0, n.v]])
    case 'var': return n.v === v ? new Map([[1, 1]]) : null
    case 'neg': {
      const m = toPolyMap(n.a, v)
      if (!m) return null
      const r = new Map()
      m.forEach((c, k) => r.set(k, -c))
      return r
    }
    case '+': case '-': {
      const a = toPolyMap(n.a, v), b = toPolyMap(n.b, v)
      if (!a || !b) return null
      const s = n.t === '+' ? 1 : -1
      const r = new Map(a)
      b.forEach((c, k) => r.set(k, (r.get(k) || 0) + s * c))
      return r
    }
    case '*': {
      const a = toPolyMap(n.a, v), b = toPolyMap(n.b, v)
      if (!a || !b) return null
      const r = new Map()
      a.forEach((ca, ka) => b.forEach((cb, kb) => {
        const k = ka + kb
        r.set(k, (r.get(k) || 0) + ca * cb)
      }))
      if (r.size > MAX_TERMS) throw new Error('展开后项数太多')
      return r
    }
    case '^': {
      const base = toPolyMap(n.a, v)
      if (!base || n.b.t !== 'num' || !Number.isInteger(n.b.v) || n.b.v < 0) return null
      let acc = new Map([[0, 1]])
      for (let i = 0; i < n.b.v; i++) {
        const r = new Map()
        acc.forEach((ca, ka) => base.forEach((cb, kb) => {
          const k = ka + kb
          r.set(k, (r.get(k) || 0) + ca * cb)
        }))
        acc = r
      }
      return acc
    }
  }
  return null
}

function frac(x) { return Math.round(x * 1e10) / 1e10 }

function coefText(c) {
  if (Math.abs(c - Math.round(c)) < 1e-12) return String(Math.round(c))
  return String(frac(c))
}

/** 因式分解：整数/有理根这一档，做不了就诚实报错 */
export function factorText(src, v) {
  const p = parseExpr(src)
  if (!p.ok) throw new Error(p.err || '式子看不懂')
  let cs = polyCoefs(p.ast, v)
  if (!cs) throw new Error('这个式子不是关于 ' + v + ' 的多项式，没法分解')
  if (cs.length - 1 < 1) return toStr(p.ast)
  if (cs.length - 1 > 4) throw new Error('因式分解最多支持 4 次')
  const roots = []
  for (let guard = 0; guard < 8; guard++) {
    if (cs.length - 1 < 1) break
    const rs = rationalRoots(cs)
    if (!rs.length) break
    const f = rs[0]
    roots.push(f)
    cs = polyDiv(cs, f.p / f.q)
  }
  if (cs.length - 1 === 2) {
    const c = cs[0], b = cs[1], a = cs[2]
    const disc = b * b - 4 * a * c
    if (disc >= 0) {
      const sq = Math.sqrt(disc)
      const r1 = (-b + sq) / (2 * a), r2 = (-b - sq) / (2 * a)
      roots.push(toFrac(r1))
      if (Math.abs(r1 - r2) > 1e-9) roots.push(toFrac(r2))
      cs = [1]
    }
  }
  const groups = []
  for (const r of roots) {
    const key = r.p + '/' + r.q
    const g = groups.find(x => x.key === key)
    if (g) g.n++
    else groups.push({ key: key, r: r, n: 1 })
  }
  const constTerm = cs.length === 1 ? cs[0] : null
  if (!groups.length) return constTerm === null ? polyText(cs, v) : coefText(constTerm)
  const parts = []
  const init = constTerm === null ? cs[cs.length - 1] : constTerm
  if (Math.abs(init - 1) > 1e-12) parts.push(coefText(init))
  if (constTerm === null) parts.push(polyText(cs, v))
  for (const g of groups) {
    const one = fracFactor(g.r, v)
    parts.push(g.n > 1 ? one + '^' + g.n : one)
  }
  return parts.length ? parts.join('') : '1'
}

function fracFactor(r, v) {
  if (r.p === 0) return v
  const inner = r.p > 0 ? v + ' - ' + r.p : v + ' + ' + (-r.p)
  if (r.q === 1) return '(' + inner + ')'
  return '(' + r.q + v + (r.p > 0 ? ' - ' + r.p : ' + ' + (-r.p)) + ')'
}

/** 浮点根转成小分母分数（分母超过 8 就退回小数） */
function toFrac(x) {
  for (let q = 1; q <= 8; q++) {
    const pnum = Math.round(x * q)
    if (Math.abs(x - pnum / q) < 1e-8) {
      const g = gcd(Math.abs(pnum), q)
      return { p: pnum / g, q: q / g }
    }
  }
  return { p: Math.round(x * 1000) / 1000, q: 1 }
}

function gcd(a, b) { while (b) { const t = a % b; a = b; b = t } return a || 1 }

function polyVal(cs, x) {
  let s = 0
  for (let i = cs.length - 1; i >= 0; i--) s = s * x + cs[i]
  return s
}

function polyDiv(cs, r) {
  // 除以 (x - r)
  const n = cs.length - 1
  const out = new Array(n).fill(0)
  let carry = 0
  for (let i = n; i >= 1; i--) {
    const c = cs[i] + carry
    out[i - 1] = c
    carry = c * r
  }
  while (out.length > 1 && Math.abs(out[out.length - 1]) < 1e-12) out.pop()
  return out
}

function rationalRoots(cs) {
  const out = []
  const a0 = cs[0], an = cs[cs.length - 1]
  if (Math.abs(a0) < 1e-12) return [{ p: 0, q: 1 }]
  const ps = divisors(Math.abs(Math.round(a0)))
  const qs = divisors(Math.abs(Math.round(an)))
  for (const q of qs) {
    for (const p of ps) {
      for (const sgn of [1, -1]) {
        const f = normFrac(sgn * p, q)
        const r = f.p / f.q
        if (Math.abs(polyVal(cs, r)) < 1e-9 && !out.some(x => Math.abs(x.p / x.q - r) < 1e-9)) out.push(f)
      }
    }
  }
  return out.sort((x, y) => x.p / x.q - y.p / y.q)
}

function normFrac(p, q) { const g = gcd(Math.abs(p), Math.abs(q)) || 1; return { p: p / g, q: q / g } }

function divisors(n) {
  const out = []
  for (let i = 1; i * i <= n; i++) {
    if (n % i === 0) { out.push(i); if (i !== n / i) out.push(n / i) }
  }
  return out.length ? out : [1]
}

function polyText(cs, v) {
  const parts = []
  for (let i = cs.length - 1; i >= 0; i--) {
    const c = cs[i]
    if (Math.abs(c) < 1e-12) continue
    const abs = Math.abs(c)
    let term
    if (i === 0) term = coefText(abs)
    else if (i === 1) term = (Math.abs(abs - 1) < 1e-12 ? '' : coefText(abs)) + v
    else term = (Math.abs(abs - 1) < 1e-12 ? '' : coefText(abs)) + v + '^' + i
    if (!parts.length) parts.push((c < 0 ? '-' : '') + term)
    else parts.push((c < 0 ? ' - ' : ' + ') + term)
  }
  return parts.join('') || '0'
}

/** 解方程：左右两边都当关于 v 的多项式，求零点 */
export function solveText(left, right, v) {
  const a = parseExpr(left), b = parseExpr(right)
  if (!a.ok) throw new Error(a.err || '左边看不懂')
  if (!b.ok) throw new Error(b.err || '右边看不懂')
  const expr = { t: '-', a: a.ast, b: b.ast }
  const cs = polyCoefs(expr, v)
  if (!cs) throw new Error('只支持整式方程（关于 ' + v + ' 的多项式）')
  const deg = cs.length - 1
  if (deg < 1) return cs[0] === 0 ? '任意 ' + v + ' 都是解' : '无解'
  const roots = []
  if (deg === 1) roots.push(-cs[0] / cs[1])
  else if (deg === 2) {
    const [c, b2, a2] = cs
    const disc = b2 * b2 - 4 * a2 * c
    if (disc < 0) return '无实数解（判别式 ' + coefText(disc) + ' < 0）'
    if (disc === 0) roots.push(-b2 / (2 * a2))
    else {
      roots.push((-b2 + Math.sqrt(disc)) / (2 * a2))
      roots.push((-b2 - Math.sqrt(disc)) / (2 * a2))
    }
  } else {
    // 3~4 次：数值求根（Durand-Kerner 太夸张，用牛顿 + 缩小区间）
    const rs = numericRoots(cs)
    if (!rs.length) throw new Error('这个 ' + deg + ' 次方程没找到实根')
    for (const r of rs) roots.push(r)
  }
  roots.sort((x, y) => x - y)
  const uniq = []
  for (const r of roots) if (!uniq.some(x => Math.abs(x - r) < 1e-7)) uniq.push(r)
  return uniq.map(r => v + ' = ' + coefText(r)).join('，')
}

function numericRoots(cs) {
  const out = []
  const lo = -50, hi = 50, N = 2000
  let prev = polyVal(cs, lo), prevX = lo
  for (let i = 1; i <= N; i++) {
    const x = lo + (hi - lo) * i / N
    const y = polyVal(cs, x)
    if (prev === 0) out.push(prevX)
    else if (prev * y < 0) {
      let a = prevX, b = x
      for (let k = 0; k < 60; k++) {
        const m = (a + b) / 2
        if (polyVal(cs, a) * polyVal(cs, m) <= 0) b = m; else a = m
      }
      out.push((a + b) / 2)
    }
    prev = y; prevX = x
  }
  return out
}

/* ------------------------------------------------------------------ */
/* 求导                                                               */
/* ------------------------------------------------------------------ */

export function deriveText(src, v) {
  const p = parseExpr(src)
  if (!p.ok) throw new Error(p.err || '式子看不懂')
  const d = derive(p.ast, v)
  return toStr(fold(d, v))
}

function derive(n, v) {
  switch (n.t) {
    case 'num': case 'imag': return num(0)
    case 'var': return num(n.v === v ? 1 : 0)
    case 'neg': return { t: 'neg', a: derive(n.a, v) }
    case '+': return { t: '+', a: derive(n.a, v), b: derive(n.b, v) }
    case '-': return { t: '-', a: derive(n.a, v), b: derive(n.b, v) }
    case '*': return {
      t: '+',
      a: { t: '*', a: derive(n.a, v), b: n.b },
      b: { t: '*', a: n.a, b: derive(n.b, v) }
    }
    case '/': return {
      t: '/',
      a: { t: '-', a: { t: '*', a: derive(n.a, v), b: n.b }, b: { t: '*', a: n.a, b: derive(n.b, v) } },
      b: { t: '^', a: n.b, b: num(2) }
    }
    case '^': {
      const baseHasVar = !freeOf(n.a, v)
      const expHasVar = !freeOf(n.b, v)
      if (!expHasVar) {
        // u^n -> n*u^(n-1)*u'
        return {
          t: '*',
          a: { t: '*', a: n.b, b: { t: '^', a: n.a, b: { t: '-', a: n.b, b: num(1) } } },
          b: baseHasVar ? derive(n.a, v) : num(0)
        }
      }
      // u^v -> u^v*(v'*ln u + v*u'/u)
      return {
        t: '*',
        a: n,
        b: {
          t: '+',
          a: { t: '*', a: derive(n.b, v), b: { t: 'call', v: 'ln', args: [n.a] } },
          b: { t: '*', a: n.b, b: { t: '/', a: derive(n.a, v), b: n.a } }
        }
      }
    }
    case 'call': return deriveCall(n, v)
  }
  throw new Error('这个式子暂时不会求导')
}

function deriveCall(n, v) {
  const u = n.args[0]
  if (n.args.length !== 1) throw new Error('只支持一元函数求导')
  const du = derive(u, v)
  const mul = (f) => ({ t: '*', a: f, b: du })
  switch (n.v) {
    case 'sin': return mul({ t: 'call', v: 'cos', args: [u] })
    case 'cos': return { t: 'neg', a: mul({ t: 'call', v: 'sin', args: [u] }) }
    case 'tan': return mul({ t: '/', a: num(1), b: { t: '^', a: { t: 'call', v: 'cos', args: [u] }, b: num(2) } })
    case 'ln': case 'log': return mul({ t: '/', a: num(1), b: u })
    case 'exp': return mul({ t: 'call', v: 'exp', args: [u] })
    case 'sqrt': return mul({ t: '/', a: num(1), b: { t: '*', a: num(2), b: { t: 'call', v: 'sqrt', args: [u] } } })
    case 'abs': return mul({ t: '/', a: u, b: { t: 'call', v: 'abs', args: [u] } })
  }
  throw new Error('暂时不会对 ' + n.v + ' 求导')
}

/* ------------------------------------------------------------------ */
/* 极限（数值）                                                        */
/* ------------------------------------------------------------------ */

export function limitText(src, v, at) {
  const p = parseExpr(src)
  if (!p.ok) throw new Error(p.err || '式子看不懂')
  const f = (x) => {
    try {
      const r = evalAst(p.ast, { [v]: x })
      return typeof r === 'number' ? r : NaN
    } catch (e) { return NaN }
  }
  const a = at === 'inf' ? Infinity : at === '-inf' ? -Infinity : Number(at)
  if (!isFinite(a)) {
    const big = a > 0 ? [1e3, 1e6, 1e9] : [-1e3, -1e6, -1e9]
    const vals = big.map(f).filter(x => isFinite(x))
    if (!vals.length) throw new Error('取不到值')
    const last = vals[vals.length - 1]
    const stable = vals.length > 1 && Math.abs(last - vals[vals.length - 2]) < 1e-5 * Math.max(1, Math.abs(last))
    if (stable) return numText(snap(last))
    // 还没稳：按 1/x 的误差量级做一次 Richardson 外推
    const rich = 2 * vals[vals.length - 1] - vals[vals.length - 2]
    if (Math.abs(rich - last) < 0.5 * Math.max(1, Math.abs(last))) return numText(snap(rich))
    // 绝对值单调变小且已经很接近 0：判 0
    const abs = vals.map(x => Math.abs(x))
    if (abs[abs.length - 1] < 1e-6 && abs.every((v, i) => i === 0 || v <= abs[i - 1] * 1.01)) return '0'
    if (vals.every(x => x > 0) || vals.every(x => x < 0)) return last > 0 ? '+∞' : '-∞'
    throw new Error('数值上不收敛')
  }
  const side = (dir) => {
    const hs = [1e-2, 1e-3, 1e-4, 1e-5, 1e-6]
    const vs = hs.map(h => f(a + dir * h))
    for (let i = 1; i < vs.length; i++) {
      const u = vs[i], w = vs[i - 1]
      if (!isFinite(u)) continue
      if (Math.abs(u - w) < 1e-5 * Math.max(1, Math.abs(u))) return u
    }
    const last = vs[vs.length - 1]
    if (Math.abs(last) > 1e6) return last > 0 ? '+∞' : '-∞'
    return isFinite(last) ? last : null
  }
  const l = side(-1), r = side(1)
  // 两侧都发散：符号相同就是 ±∞，符号相反就是不存在
  if (typeof l === 'number' && typeof r === 'number' && (Math.abs(l) > 1e5 || Math.abs(r) > 1e5)) {
    if ((l > 0) === (r > 0)) return l > 0 ? '+∞' : '-∞'
    throw new Error('极限不存在：左 ' + (l > 0 ? '+∞' : '-∞') + '，右 ' + (r > 0 ? '+∞' : '-∞'))
  }
  if (l !== null && r !== null) {
    if (typeof l === 'string' || typeof r === 'string') {
      if (l === r) return l
      throw new Error('极限不存在：左 ' + l + '，右 ' + r)
    }
    if (Math.abs(l - r) < 1e-5 * Math.max(1, Math.abs(l))) return numText(snap((l + r) / 2))
    throw new Error('极限不存在：左 ' + numText(snap(l)) + '，右 ' + numText(snap(r)))
  }
  if (l !== null) return typeof l === 'string' ? l : numText(snap(l))
  if (r !== null) return typeof r === 'string' ? r : numText(snap(r))
  throw new Error('这个点取不到极限')
}

/** 把浮点噪声收拾掉：接近整数就取整，否则留 6 位有效数字 */
function snap(x) {
  if (!isFinite(x)) return x
  if (Math.abs(x) < 1e-9) return 0
  const r = Math.round(x)
  if (Math.abs(x - r) < 1e-6) return r
  return Number(x.toPrecision(6))
}

/* ------------------------------------------------------------------ */
/* 化简（数值 + 简单整理）                                             */
/* ------------------------------------------------------------------ */

/** 展开并整理成多项式降序（页面上的「展开」） */
export function expandText(src, v) {
  const p = parseExpr(src)
  if (!p.ok) throw new Error(p.err || '式子看不懂')
  const e = fold(expand(p.ast, v), v)
  const cs = (() => { try { return polyCoefs(e, v) } catch (err) { return null } })()
  if (cs && cs.length > 1) return polyText(cs, v)
  return toStr(e)
}

/** 化简：只做常数折叠与顺序整理，不展开（「展开」用 expandText） */
export function simplifyText(src, v) {
  const p = parseExpr(src)
  if (!p.ok) throw new Error(p.err || '式子看不懂')
  return toStr(fold(p.ast, v))
}

/** 求值：有变量时按 env 代入，没有就纯算 */
export function evalText(src, env) {
  const p = parseExpr(src)
  if (!p.ok) throw new Error(p.err || '式子看不懂')
  const r = evalAst(p.ast, env || {})
  if (typeof r === 'number') return numText(frac(r))
  if (r && typeof r === 'object' && 're' in r) return numText(frac(r.re)) + (r.im >= 0 ? ' + ' : ' - ') + numText(frac(Math.abs(r.im))) + 'i'
  return String(r)
}
