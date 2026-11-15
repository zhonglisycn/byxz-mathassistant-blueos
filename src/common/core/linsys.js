/**
 * 多元一次方程组：把「x+y=6；2x-y=0」这种式子解析成线性方程组，再做高斯消元。
 * 最多 5 个未知数（x y z u v），方程条数最多 8 条。
 * 纯 JS，不依赖 BigInt，真机 quickjs 也能跑。
 */
import { parseExpr, formatNumber, formatExact } from './calc.js'

const MAX_VARS = 5
const MAX_EQ = 8
const NAME_ORDER = ['x', 'y', 'z', 'u', 'v', 'w']

/* ---------------- 线性表达式的抽取 ---------------- */

function zero() { return {} }
function addCoef(a, b, sign) {
  const out = {}
  for (const k in a) out[k] = a[k]
  for (const k in b) {
    const v = (out[k] || 0) + sign * b[k]
    if (Math.abs(v) > 1e-12) out[k] = v
    else delete out[k]
  }
  return out
}
function scaleCoef(a, f) {
  const out = {}
  for (const k in a) {
    const v = a[k] * f
    if (Math.abs(v) > 1e-12) out[k] = v
  }
  return out
}

/** 把 AST 抽成 { coefs:{x:2,y:-1}, k:3 }，只接受线性形式 */
function linear(node) {
  if (!node) return { ok: false, err: '式子不完整' }
  switch (node.t) {
    case 'num':
      return { ok: true, coefs: zero(), k: node.v }
    case 'var':
      return { ok: true, coefs: { [node.v]: 1 }, k: 0 }
    case 'neg': {
      const a = linear(node.a)
      if (!a.ok) return a
      return { ok: true, coefs: scaleCoef(a.coefs, -1), k: -a.k }
    }
    case '+': case '-': {
      const a = linear(node.a)
      if (!a.ok) return a
      const b = linear(node.b)
      if (!b.ok) return b
      return { ok: true, coefs: addCoef(a.coefs, b.coefs, node.t === '+' ? 1 : -1), k: a.k + (node.t === '+' ? b.k : -b.k) }
    }
    case '*': {
      const a = linear(node.a)
      if (!a.ok) return a
      const b = linear(node.b)
      if (!b.ok) return b
      const an = Object.keys(a.coefs).length
      const bn = Object.keys(b.coefs).length
      if (an > 0 && bn > 0) return { ok: false, err: '出现两个未知数相乘，这不是一次方程' }
      if (an > 0) return { ok: true, coefs: scaleCoef(a.coefs, b.k), k: a.k * b.k }
      if (bn > 0) return { ok: true, coefs: scaleCoef(b.coefs, a.k), k: a.k * b.k }
      return { ok: true, coefs: zero(), k: a.k * b.k }
    }
    case '/': {
      const a = linear(node.a)
      if (!a.ok) return a
      const b = linear(node.b)
      if (!b.ok) return b
      if (Object.keys(b.coefs).length > 0) return { ok: false, err: '未知数不能做除数' }
      if (Math.abs(b.k) < 1e-12) return { ok: false, err: '除数不能是 0' }
      return { ok: true, coefs: scaleCoef(a.coefs, 1 / b.k), k: a.k / b.k }
    }
    case '^': {
      // 只允许 x^1、常数^常数；x^2 说明不是一次
      const a = linear(node.a)
      const b = linear(node.b)
      if (!a.ok) return a
      if (!b.ok) return b
      const an = Object.keys(a.coefs).length
      const bn = Object.keys(b.coefs).length
      if (an > 0 && Math.abs(b.k - 1) < 1e-12) return a
      if (an > 0 || bn > 0) return { ok: false, err: '未知数只能是一次的' }
      return { ok: true, coefs: zero(), k: Math.pow(a.k, b.k) }
    }
    case 'call': {
      const name = node.v
      if (name !== 'abs' && name !== 'sqrt') return { ok: false, err: '不支持函数 ' + name + ' 出现在方程里' }
      const a = linear(node.args[0])
      if (!a.ok) return a
      if (Object.keys(a.coefs).length > 0) return { ok: false, err: '未知数不能出现在 ' + name + ' 里' }
      if (name === 'abs') return { ok: true, coefs: zero(), k: Math.abs(a.k) }
      if (a.k < 0) return { ok: false, err: '负数不能开方' }
      return { ok: true, coefs: zero(), k: Math.sqrt(a.k) }
    }
    case 'imag':
      return { ok: false, err: '方程组里不用虚数 i' }
    default:
      return { ok: false, err: '不支持这种写法' }
  }
}

/** 一行式子 → { coefs, k } 表示 sum(coefs*v) = k */
export function parseLinearLine(src) {
  const raw = String(src == null ? '' : src).trim()
  if (!raw) return { ok: false, err: '空了一条方程' }
  const text = raw.replace(/＝/g, '=').replace(/＋/g, '+').replace(/－/g, '-').replace(/，/g, ',')
  const parts = text.split('=')
  if (parts.length !== 2) return { ok: false, err: '每条方程要有且只有一个等号' }
  const L = parseExpr(parts[0])
  if (!L.ok) return { ok: false, err: L.err }
  const R = parseExpr(parts[1])
  if (!R.ok) return { ok: false, err: R.err }
  const a = linear(L.ast)
  if (!a.ok) return { ok: false, err: a.err }
  const b = linear(R.ast)
  if (!b.ok) return { ok: false, err: b.err }
  return { ok: true, coefs: addCoef(a.coefs, b.coefs, -1), k: b.k - a.k }
}

/* ---------------- 高斯消元（带列主元） ---------------- */

function solveMatrix(A, b, n) {
  const m = A.length
  const M = []
  for (let i = 0; i < m; i++) M.push(A[i].slice(0, n).concat([b[i]]))
  const steps = []
  let rank = 0
  for (let col = 0; col < n && rank < m; col++) {
    let piv = -1, best = 0
    for (let r = rank; r < m; r++) {
      const v = Math.abs(M[r][col])
      if (v > best) { best = v; piv = r }
    }
    if (best < 1e-9) continue
    if (piv !== rank) { const t = M[piv]; M[piv] = M[rank]; M[rank] = t }
    const p = M[rank][col]
    for (let c = col; c <= n; c++) M[rank][c] /= p
    for (let r = 0; r < m; r++) {
      if (r === rank) continue
      const f = M[r][col]
      if (Math.abs(f) < 1e-12) continue
      for (let c = col; c <= n; c++) M[r][c] -= f * M[rank][c]
    }
    steps.push('第 ' + (rank + 1) + ' 步：消去 ' + NAME_ORDER[col])
    rank++
  }
  // 检查矛盾行 0 = c
  for (let r = 0; r < m; r++) {
    let allZero = true
    for (let c = 0; c < n; c++) if (Math.abs(M[r][c]) > 1e-9) { allZero = false; break }
    if (allZero && Math.abs(M[r][n]) > 1e-9) return { kind: 'none', steps }
  }
  if (rank < n) return { kind: 'infinite', rank, steps }
  const x = new Array(n).fill(0)
  for (let r = 0; r < rank; r++) {
    for (let c = 0; c < n; c++) {
      if (Math.abs(M[r][c] - 1) < 1e-12) { x[c] = M[r][n]; break }
    }
  }
  return { kind: 'unique', values: x, steps }
}

/**
 * 解文本方程组。方程用 ； ; ， , 或换行分隔。
 * 返回 { ok, err, vars, kind:'unique'|'none'|'infinite', values, steps, eqCount }
 */
export function solveSystemText(text, opts) {
  const o = opts || {}
  const maxVars = o.maxVars || MAX_VARS
  const src = String(text == null ? '' : text).replace(/；/g, ';').replace(/，/g, ';').replace(/\n/g, ';')
  const lines = src.split(';').map(s => s.trim()).filter(s => s.length > 0)
  if (!lines.length) return { ok: false, err: '还没有输入方程' }
  if (lines.length > MAX_EQ) return { ok: false, err: '最多支持 ' + MAX_EQ + ' 条方程' }

  const rows = []
  const varSet = {}
  for (let i = 0; i < lines.length; i++) {
    const r = parseLinearLine(lines[i])
    if (!r.ok) return { ok: false, err: '第 ' + (i + 1) + ' 条：' + r.err }
    for (const k in r.coefs) varSet[k] = true
    rows.push(r)
  }
  const vars = NAME_ORDER.filter(k => varSet[k])
  const extra = Object.keys(varSet).filter(k => NAME_ORDER.indexOf(k) < 0)
  if (extra.length) return { ok: false, err: '不认识的未知数：' + extra.join('、') }
  if (!vars.length) return { ok: false, err: '没有找到未知数' }
  if (vars.length > maxVars) return { ok: false, err: '最多支持 ' + maxVars + ' 个未知数' }

  const A = rows.map(r => vars.map(v => r.coefs[v] || 0))
  const b = rows.map(r => r.k)
  const res = solveMatrix(A, b, vars.length)
  if (res.kind === 'none') return { ok: true, vars, kind: 'none', values: [], steps: ['无解：方程组互相矛盾'] }
  if (res.kind === 'infinite') return { ok: true, vars, kind: 'infinite', values: [], steps: ['有无穷多组解（方程不够或彼此重复）'] }
  return { ok: true, vars, kind: 'unique', values: res.values, steps: res.steps }
}

/** 把解格式化成展示行 */
export function formatSystemSolution(res, opts) {
  const o = opts || {}
  const exactFirst = !!o.exactFirst
  if (!res || !res.ok) return []
  if (res.kind === 'none') return ['无解']
  if (res.kind === 'infinite') return ['无穷多组解']
  const exact = res.values.map(v => formatExact(v))
  const allExact = exact.every(x => x !== null)
  const line = (fn) => res.vars.map((v, i) => v + ' = ' + fn(i)).join('，')
  const fl = line(i => formatNumber(res.values[i]))
  if (exactFirst && allExact) return [line(i => exact[i]), fl]
  return allExact ? [fl, line(i => exact[i])] : [fl]
}
