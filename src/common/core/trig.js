/**
 * 三角函数与特殊角精确值
 *
 * 为什么单独一个模块：
 *   calc.js 的 sin/cos/tan 走浮点，0.5 这样的结果背后其实是 1/2，
 *   而学生在表里要看到的是 √3/2 这种**精确**写法。这里用一张小表把
 *   0°~360° 的特殊角（15° 起每 15°，但只收常见角）的六个函数值写成
 *   分数/根式字符串，供「三角函数表」页直接渲染，也供其它页取用。
 *
 * 约束：表里只写**准确**的式子；非特殊角返回 null，由调用方退回数值。
 */

/** 六个函数的中文名（顺序即表的列顺序） */
export const FNS = [
  { k: 'sin', name: 'sin', cn: '正弦' },
  { k: 'cos', name: 'cos', cn: '余弦' },
  { k: 'tan', name: 'tan', cn: '正切' },
  { k: 'cot', name: 'cot', cn: '余切' },
  { k: 'sec', name: 'sec', cn: '正割' },
  { k: 'csc', name: 'csc', cn: '余割' }
]

/** 反三角（值 → 角）三行 */
export const INV_FNS = [
  { k: 'asin', name: 'arcsin', cn: '反正弦' },
  { k: 'acos', name: 'arccos', cn: '反余弦' },
  { k: 'atan', name: 'arctan', cn: '反正切' }
]

/**
 * 特殊角表（度 → 弧度文字 + 六个函数精确值）
 * 值一律用字符串；'—' 表示该点无定义（tan 90° 之类）。
 * 近似值不写在这里，由 value() 现算，避免两处数字对不上。
 */
export const ANGLES = [
  { deg: 0, rad: '0', sin: '0', cos: '1', tan: '0', cot: '—', sec: '1', csc: '—' },
  { deg: 15, rad: 'π/12', sin: '(√6 − √2)/4', cos: '(√6 + √2)/4', tan: '2 − √3', cot: '2 + √3', sec: '(√6 − √2)', csc: '(√6 + √2)' },
  { deg: 30, rad: 'π/6', sin: '1/2', cos: '√3/2', tan: '√3/3', cot: '√3', sec: '2√3/3', csc: '2' },
  { deg: 45, rad: 'π/4', sin: '√2/2', cos: '√2/2', tan: '1', cot: '1', sec: '√2', csc: '√2' },
  { deg: 60, rad: 'π/3', sin: '√3/2', cos: '1/2', tan: '√3', cot: '√3/3', sec: '2', csc: '2√3/3' },
  { deg: 75, rad: '5π/12', sin: '(√6 + √2)/4', cos: '(√6 − √2)/4', tan: '2 + √3', cot: '2 − √3', sec: '(√6 + √2)', csc: '(√6 − √2)' },
  { deg: 90, rad: 'π/2', sin: '1', cos: '0', tan: '—', cot: '0', sec: '—', csc: '1' },
  { deg: 120, rad: '2π/3', sin: '√3/2', cos: '-1/2', tan: '-√3', cot: '-√3/3', sec: '-2', csc: '2√3/3' },
  { deg: 135, rad: '3π/4', sin: '√2/2', cos: '-√2/2', tan: '-1', cot: '-1', sec: '-√2', csc: '√2' },
  { deg: 150, rad: '5π/6', sin: '1/2', cos: '-√3/2', tan: '-√3/3', cot: '-√3', sec: '-2√3/3', csc: '2' },
  { deg: 180, rad: 'π', sin: '0', cos: '-1', tan: '0', cot: '—', sec: '-1', csc: '—' },
  { deg: 210, rad: '7π/6', sin: '-1/2', cos: '-√3/2', tan: '√3/3', cot: '√3', sec: '-2√3/3', csc: '-2' },
  { deg: 225, rad: '5π/4', sin: '-√2/2', cos: '-√2/2', tan: '1', cot: '1', sec: '-√2', csc: '-√2' },
  { deg: 240, rad: '4π/3', sin: '-√3/2', cos: '-1/2', tan: '√3', cot: '√3/3', sec: '-2', csc: '-2√3/3' },
  { deg: 270, rad: '3π/2', sin: '-1', cos: '0', tan: '—', cot: '0', sec: '—', csc: '-1' },
  { deg: 300, rad: '5π/3', sin: '-√3/2', cos: '1/2', tan: '-√3', cot: '-√3/3', sec: '2', csc: '-2√3/3' },
  { deg: 315, rad: '7π/4', sin: '-√2/2', cos: '√2/2', tan: '-1', cot: '-1', sec: '√2', csc: '-√2' },
  { deg: 330, rad: '11π/6', sin: '-1/2', cos: '√3/2', tan: '-√3/3', cot: '-√3', sec: '2√3/3', csc: '-2' },
  { deg: 360, rad: '2π', sin: '0', cos: '1', tan: '0', cot: '—', sec: '1', csc: '—' }
]

function toRad(deg) { return deg * Math.PI / 180 }

/** 六个函数的浮点值（deg 制入参） */
export function value(fn, deg) {
  const r = toRad(deg)
  switch (fn) {
    case 'sin': return Math.sin(r)
    case 'cos': return Math.cos(r)
    case 'tan': return Math.abs(Math.cos(r)) < 1e-15 ? NaN : Math.tan(r)
    case 'cot': return Math.abs(Math.sin(r)) < 1e-15 ? NaN : Math.cos(r) / Math.sin(r)
    case 'sec': return Math.abs(Math.cos(r)) < 1e-15 ? NaN : 1 / Math.cos(r)
    case 'csc': return Math.abs(Math.sin(r)) < 1e-15 ? NaN : 1 / Math.sin(r)
  }
  return NaN
}

/** 取某角某函数的精确文字（没有就不返回 null） */
export function exact(deg, fn) {
  for (let i = 0; i < ANGLES.length; i++) {
    if (ANGLES[i].deg === Number(deg)) {
      const v = ANGLES[i][fn]
      return typeof v === 'string' ? v : null
    }
  }
  return null
}

/** 一行：{ deg, rad, cells:[{fn, txt, num}] }；txt 精确值，没有则给四位小数 */
export function rowAt(deg) {
  for (let i = 0; i < ANGLES.length; i++) {
    if (ANGLES[i].deg === Number(deg)) return buildRow(ANGLES[i])
  }
  return buildRow({ deg: Number(deg), rad: radText(Number(deg)) })
}

function buildRow(a) {
  const cells = FNS.map(function (f) {
    const txt = typeof a[f.k] === 'string' ? a[f.k] : null
    const num = value(f.k, a.deg)
    return { fn: f.k, txt: txt === null ? fmt(num) : txt, num: num }
  })
  return { deg: a.deg, rad: a.rad, cells: cells }
}

/** 角度 → 弧度文字：整数 π 分数（约到 /12） */
export function radText(deg) {
  if (!isFinite(deg)) return ''
  const n = Math.round(deg / 15)
  if (Math.abs(n * 15 - deg) > 1e-9) return trimNum(deg) + '° = ' + trimNum(toRad(deg))
  let up = n, down = 12
  if (up === 0) return '0'
  if (up % 12 === 0) return (up / 12 === 1 ? '' : (up / 12)) + 'π'
  const g = gcd(Math.abs(up), down)
  up = up / g; down = down / g
  const sign = up < 0 ? '-' : ''
  up = Math.abs(up)
  const head = up === 1 ? '' : up
  return sign + head + 'π/' + down
}

/** 反三角：值 → 角（度），只认表里出现的精确点 */
export function inverse(fn, v) {
  const pairs = [
    { v: 0, asin: '0°', acos: '90°', atan: '0°' },
    { v: 0.5, asin: '30°', acos: '60°', atan: null },
    { v: Math.SQRT1_2, asin: '45°', acos: '45°', atan: null },
    { v: Math.sqrt(3) / 2, asin: '60°', acos: '30°', atan: null },
    { v: 1, asin: '90°', acos: '0°', atan: '45°' },
    { v: Math.sqrt(3) / 3, asin: null, acos: null, atan: '30°' },
    { v: Math.sqrt(3), asin: null, acos: null, atan: '60°' },
    { v: -1, asin: '-90°', acos: '180°', atan: '-45°' }
  ]
  for (let i = 0; i < pairs.length; i++) {
    if (Math.abs(pairs[i].v - v) < 1e-9 && pairs[i][fn]) return pairs[i][fn]
  }
  return null
}

function fmt(x) {
  if (!isFinite(x)) return '—'
  if (Math.abs(x) < 1e-12) return '0'
  return String(Math.round(x * 10000) / 10000)
}

function trimNum(x) {
  return String(Math.round(x * 10000) / 10000)
}

function gcd(a, b) {
  while (b) { const t = a % b; a = b; b = t }
  return a || 1
}

export default {
  FNS: FNS,
  INV_FNS: INV_FNS,
  ANGLES: ANGLES,
  value: value,
  exact: exact,
  rowAt: rowAt,
  radText: radText,
  inverse: inverse
}
