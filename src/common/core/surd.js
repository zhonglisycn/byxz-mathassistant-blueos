/**
 * 根式精确运算（二次根式）
 *
 * 值统一表示为若干项之和：  v = Σ (nᵢ / dᵢ) · √mᵢ
 *   - mᵢ 为无平方因子的正整数（mᵢ=1 表示这一项是有理数）
 *   - dᵢ > 0，且 gcd(|nᵢ|, dᵢ) = 1
 * 这样 √2 + √8 能合并成 3√2、√2 · √6 能化成 2√3、1/√2 能有理化成 √2/2，
 * 而 (1+√2)(3−√2) 这类两项相乘也能得到 1 + 2√2。
 *
 * 本模块只做精确的符号变换，不依赖 calc.js；解析失败时返回 ok:false，
 * 调用方按原来的数值路径显示即可（不改变既有功能）。
 */

/* ------------------------------------------------------------------ */
/* 整数 / 有理数小工具                                                  */
/* ------------------------------------------------------------------ */

function gcd(a, b) {
  a = Math.abs(Math.round(a))
  b = Math.abs(Math.round(b))
  while (b) { const t = b; b = a % b; a = t }
  return a || 1
}

function isInt(v) { return isFinite(v) && Math.abs(v - Math.round(v)) < 1e-12 }

/** 整数 v（>0）拆成 k²·m，m 无平方因子；返回 { k, m } */
export function sqFree(v) {
  let m = Math.max(1, Math.round(v))
  let k = 1
  for (let f = 2; f * f <= m; f++) {
    while (m % (f * f) === 0) { m = m / (f * f); k *= f }
  }
  return { k: k, m: m }
}

function rat(n, d) {
  if (!isFinite(n) || !isFinite(d) || d === 0) return null
  if (d < 0) { n = -n; d = -d }
  const g = gcd(n, d)
  return { n: Math.round(n / g), d: Math.round(d / g) }
}

function ratAdd(a, b) { return rat(a.n * b.d + b.n * a.d, a.d * b.d) }
function ratSub(a, b) { return rat(a.n * b.d - b.n * a.d, a.d * b.d) }
function ratMul(a, b) { return rat(a.n * b.n, a.d * b.d) }
function ratDiv(a, b) { return b.n === 0 ? null : rat(a.n * b.d, a.d * b.n) }

/* ------------------------------------------------------------------ */
/* 项与规范化                                                          */
/* ------------------------------------------------------------------ */

/** 单项：value = (n/d)·√m */
function term(m, n, d) {
  if (!m || m < 1) return null
  const r = rat(n, d === undefined ? 1 : d)
  if (!r) return null
  if (r.n === 0) return null
  return { m: Math.round(m), n: r.n, d: r.d }
}

/** 合并同类根式项、去掉零项、按 m 升序（有理项在最前） */
export function norm(list) {
  const acc = {}
  for (const t of list || []) {
    if (!t || !t.n) continue
    const k = String(t.m)
    const cur = acc[k]
    acc[k] = cur ? ratAdd({ n: cur.n, d: cur.d }, { n: t.n, d: t.d }) : { n: t.n, d: t.d }
  }
  const out = []
  Object.keys(acc).forEach(function (k) {
    const r = acc[k]
    if (r && r.n !== 0) out.push({ m: Number(k), n: r.n, d: r.d })
  })
  out.sort(function (a, b) { return a.m - b.m })
  return out
}

/** 空列表代表 0 */
export const ZERO = []

export function fromInt(n) { return n ? [{ m: 1, n: Math.round(n), d: 1 }] : [] }

export function fromRat(n, d) {
  const r = rat(n, d)
  if (!r) return null
  return r.n ? [{ m: 1, n: r.n, d: r.d }] : []
}

/** √v（v 为整数）→ k√m */
export function fromSqrt(v) {
  if (v < 0) return null
  const n = Math.round(v)
  if (n !== v) return null
  const sf = sqFree(n)
  return sf.m === 1 ? fromInt(sf.k) : [{ m: sf.m, n: sf.k, d: 1 }]
}

/** √(p/q) */
export function fromSqrtRat(p, q) {
  if (q === 0) return null
  if (p < 0 || q < 0) return null
  // √(p/q) = √(p·q)/q
  const inner = fromSqrt(p * q)
  if (!inner) return null
  return inner.map(function (t) { return { m: t.m, n: t.n, d: t.d * q } }).map(function (t) {
    const r = rat(t.n, t.d)
    return r.n ? { m: t.m, n: r.n, d: r.d } : null
  }).filter(Boolean)
}

export function isZero(list) { return norm(list).length === 0 }

export function isRational(list) {
  const L = norm(list)
  return L.every(function (t) { return t.m === 1 })
}

export function toNumber(list) {
  return norm(list).reduce(function (s, t) { return s + (t.n / t.d) * Math.sqrt(t.m) }, 0)
}

/* ------------------------------------------------------------------ */
/* 四则运算                                                            */
/* ------------------------------------------------------------------ */

export function neg(list) {
  return norm(list).map(function (t) { return { m: t.m, n: -t.n, d: t.d } })
}

export function add(a, b) { return norm((a || []).concat(b || [])) }

export function sub(a, b) { return add(a, neg(b)) }

/** 两项相乘：系数相乘，根号内相乘后化简 √(m1·m2) = k·√m */
export function mul(a, b) {
  const A = norm(a), B = norm(b)
  const out = []
  for (const x of A) {
    for (const y of B) {
      const sf = sqFree(x.m * y.m)
      const n = x.n * y.n * sf.k
      const d = x.d * y.d
      const r = rat(n, d)
      out.push({ m: sf.m, n: r.n, d: r.d })
    }
  }
  return norm(out)
}

/** 单项的倒数：1 / ((n/d)√m) = (d·√m) / (n·m) */
function invSingle(t) {
  if (!t || t.n === 0) return null
  const m = t.m
  // d√m / (n·m) → 系数 d/(n·m)，根号项 √m
  const r = rat(t.d, t.n * m)
  if (!r) return null
  return [{ m: m, n: r.n, d: r.d }]
}

/**
 * 除法：支持单项分母，以及「有理项 + 一个根式项」的分母（乘以共轭）。
 * 更复杂的分母返回 null，由调用方退回数值显示。
 */
export function surdDiv(a, b) {
  const B = norm(b)
  if (!B.length) return null
  if (B.length === 1) {
    const inv = invSingle(B[0])
    return inv ? mul(a, inv) : null
  }
  if (B.length === 2 && B[0].m === 1 && B[1].m > 1) {
    // (u + v√m) 的共轭 (u − v√m)：乘积 = u² − v²m（有理数）
    const u = { n: B[0].n, d: B[0].d }
    const v = { n: B[1].n, d: B[1].d }
    const m = B[1].m
    const u2 = ratMul(u, u)
    const v2 = ratMul(ratMul(v, v), { n: m, d: 1 })
    const den = ratSub(u2, v2)
    if (!den || den.n === 0) return null
    const conj = [{ m: 1, n: u.n, d: u.d }, { m: m, n: -v.n, d: v.d }]
    const num = mul(a, conj)
    return num.map(function (t) {
      const r = ratDiv({ n: t.n, d: t.d }, den)
      return r && r.n ? { m: t.m, n: r.n, d: r.d } : null
    }).filter(Boolean)
  }
  return null
}

/** 整数次幂（负指数走倒数） */
export function pow(a, k) {
  const e = Math.round(k)
  if (!isFinite(k) || Math.abs(k - e) > 1e-9) return null
  if (e === 0) return fromInt(1)
  if (e < 0) {
    const inv = surdDiv(fromInt(1), a)
    return inv ? pow(inv, -e) : null
  }
  let acc = fromInt(1)
  for (let i = 0; i < e; i++) acc = mul(acc, a)
  return acc
}

/** 对单项取平方根：√((n/d)√m) 只支持 m=1（即 √(有理数)） */
export function surdSqrt(list) {
  const L = norm(list)
  if (!L.length) return ZERO
  if (L.length !== 1 || L[0].m !== 1) return null
  const t = L[0]
  if (t.n < 0) return null
  return fromSqrtRat(t.n, t.d)
}

/* ------------------------------------------------------------------ */
/* 文本化                                                              */
/* ------------------------------------------------------------------ */

function coefText(t, forceUnit) {
  const neg = t.n < 0
  const a = Math.abs(t.n)
  const rad = t.m === 1 ? '' : '√' + t.m
  let s
  if (rad && a === 1 && !forceUnit) s = rad
  else s = String(a) + rad
  if (t.d !== 1) s = rad ? s + '/' + t.d : (a % t.d === 0 ? String(a / t.d) : s + '/' + t.d)
  return (neg ? '-' : '') + s
}

function bodyText(t) {
  const rad = t.m === 1 ? '' : '√' + t.m
  const a = Math.abs(t.n)
  let s = rad && a === 1 ? rad : String(a) + rad
  if (t.d !== 1) s = (rad ? s : String(a)) + '/' + t.d
  return s
}

/** 规范化文本：3√2、−√3/2、(1 + √5)/2、√6/3、2 */
export function surdText(list) {
  const L = norm(list)
  if (!L.length) return '0'
  if (L.length === 1) {
    const t = L[0]
    const negS = t.n < 0 ? '-' : ''
    const a = Math.abs(t.n)
    const rad = t.m === 1 ? '' : '√' + t.m
    if (!rad) return t.d === 1 ? negS + a : negS + a + '/' + t.d
    const head = a === 1 ? rad : a + rad
    return negS + (t.d === 1 ? head : head + '/' + t.d)
  }
  const d0 = L[0].d
  const sameD = L.every(function (t) { return t.d === d0 })
  let s = ''
  L.forEach(function (t, i) {
    const neg = t.n < 0
    const a = Math.abs(t.n)
    const rad = t.m === 1 ? '' : '√' + t.m
    const piece = rad && a === 1 ? rad : String(a) + rad
    if (i === 0) s += (neg ? '-' : '') + piece
    else s += (neg ? ' - ' : ' + ') + piece
  })
  if (sameD && d0 !== 1) return '(' + s + ')/' + d0
  return s
}

/* ------------------------------------------------------------------ */
/* 表达式解析：整数/小数、√、+ − × ÷ ^ 与括号                          */
/* ------------------------------------------------------------------ */

function tokenize(src) {
  let s = String(src == null ? '' : src)
  s = s.replace(/[−–—]/g, '-').replace(/×/g, '*').replace(/÷/g, '/').replace(/·/g, '*')
  const out = []
  let i = 0
  while (i < s.length) {
    const c = s.charAt(i)
    if (c === ' ' || c === '\t' || c === '\n') { i++; continue }
    if (c >= '0' && c <= '9') {
      let j = i
      while (j < s.length && s.charAt(j) >= '0' && s.charAt(j) <= '9') j++
      if (s.charAt(j) === '.' && s.charAt(j + 1) >= '0' && s.charAt(j + 1) <= '9') {
        j++
        while (j < s.length && s.charAt(j) >= '0' && s.charAt(j) <= '9') j++
      }
      out.push({ t: 'num', v: s.slice(i, j) })
      i = j
      continue
    }
    if (c === '.' && s.charAt(i + 1) >= '0' && s.charAt(i + 1) <= '9') {
      let j = i + 1
      while (j < s.length && s.charAt(j) >= '0' && s.charAt(j) <= '9') j++
      out.push({ t: 'num', v: s.slice(i, j) })
      i = j
      continue
    }
    if (c === '√') { out.push({ t: 'root' }); i++; continue }
    if (c === '(' || c === ')' || c === '+' || c === '-' || c === '*' || c === '/' || c === '^') {
      out.push({ t: c }); i++; continue
    }
    return null
  }
  return out
}

function numOf(str) {
  // "1.25" → 125/100
  const dot = str.indexOf('.')
  if (dot < 0) return fromInt(Number(str))
  const iLen = dot
  const fLen = str.length - dot - 1
  return fromRat(Number(str.slice(0, iLen) + str.slice(dot + 1)), Math.pow(10, fLen))
}

function parseTokens(tk) {
  let p = 0
  const peek = function () { return tk[p] || null }
  const take = function (t) {
    const x = tk[p]
    if (!x || (t && x.t !== t)) return null
    p++
    return x
  }

  function expr() {
    let v = term()
    if (!v) return null
    while (true) {
      const x = peek()
      if (!x || (x.t !== '+' && x.t !== '-')) break
      p++
      const r = term()
      if (!r) return null
      v = x.t === '+' ? add(v, r) : sub(v, r)
    }
    return v
  }

  function term() {
    let v = unary()
    if (!v) return null
    while (true) {
      const x = peek()
      if (x && (x.t === '*' || x.t === '/')) {
        p++
        const r = unary()
        if (!r) return null
        v = x.t === '*' ? mul(v, r) : surdDiv(v, r)
        if (!v) return null
        continue
      }
      // 隐式乘法：2√3、2(1+√2)、(1+√2)(3−√2)
      if (x && (x.t === 'num' || x.t === 'root' || x.t === '(')) {
        const r = unary()
        if (!r) break
        v = mul(v, r)
        continue
      }
      break
    }
    return v
  }

  function unary() {
    const x = peek()
    if (x && x.t === '-') { p++; const v = unary(); return v ? neg(v) : null }
    if (x && x.t === '+') { p++; return unary() }
    return power()
  }

  function power() {
    let base = primary()
    if (!base) return null
    if (peek() && peek().t === '^') {
      p++
      const e = unary()
      if (!e) return null
      const n = toNumber(e)
      const r = pow(base, n)
      return r
    }
    return base
  }

  function primary() {
    const x = peek()
    if (!x) return null
    if (x.t === 'num') { p++; return numOf(x.v) }
    if (x.t === 'root') {
      p++
      const v = primary()
      return v ? surdSqrt(v) : null
    }
    if (x.t === '(') {
      p++
      const v = expr()
      if (!take(')')) return null
      return v
    }
    return null
  }

  const v = expr()
  if (!v || p !== tk.length) return null
  return v
}

/**
 * 解析并求值根式表达式。
 * 返回 { ok:true, val, text, num } 或 { ok:false, err }
 * 只要出现函数调用、变量、π、e 等无法用二次根式表示的内容，就返回 ok:false。
 */
export function parseExact(src) {
  const tk = tokenize(src)
  if (!tk || !tk.length) return { ok: false, err: '空表达式' }
  const val = parseTokens(tk)
  if (!val) return { ok: false, err: '不是纯根式表达式' }
  const num = toNumber(val)
  if (!isFinite(num)) return { ok: false, err: '无法求值' }
  return { ok: true, val: val, num: num, text: surdText(val) }
}

export default {
  ZERO: ZERO,
  sqFree: sqFree,
  norm: norm,
  fromInt: fromInt,
  fromRat: fromRat,
  fromSqrt: fromSqrt,
  fromSqrtRat: fromSqrtRat,
  isZero: isZero,
  isRational: isRational,
  toNumber: toNumber,
  neg: neg,
  add: add,
  sub: sub,
  mul: mul,
  div: surdDiv,
  pow: pow,
  sqrt: surdSqrt,
  text: surdText,
  parseExact: parseExact
}
