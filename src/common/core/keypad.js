/**
 * 数学键盘的统一规格（Calc / Mathlab / Eq / Plot / Fit 共用）
 *
 * 这里只放「按键是什么、属于哪一类、配色、按下往表达式里写什么」，
 * 不放布局尺寸——各页列数不同（计算器/方程/图像 4 列，数学求解/求函数 5~6 列），
 * 布局由各页自己的 CSS 决定，但键位顺序、分类、颜色、插入规则全部来自这里。
 */

/** 分类 → 颜色（同类同色，五页一致） */
export const COLOR = {
  num: '#ffffff',
  op: '#f7b336',
  const: '#2ed49a',
  fx: '#0972f0',
  br: '#c9ced8',
  del: '#ff3838',
  mv: '#9a9a9a',
  var: '#2ed49a'
}

/** 纯符号键：字号统一走 t-icon */
export const ICONS = { '◀': 1, '▶': 1, '←': 1 }

/** 编辑键（各页都放最上或最下，顺序一致） */
export const EDIT_ROW = [['◀', 'del'], ['←', 'del'], ['C', 'del'], ['▶', 'del']]

/** 表达式键盘（计算器 / 函数图像）：12 行 × 4 列 */
export const CORE_ROWS = [
  [['7', 'num'], ['8', 'num'], ['9', 'num'], ['÷', 'op']],
  [['4', 'num'], ['5', 'num'], ['6', 'num'], ['×', 'op']],
  [['1', 'num'], ['2', 'num'], ['3', 'num'], ['−', 'op']],
  [['0', 'num'], ['.', 'num'], ['+', 'op'], ['^', 'op']],
  [['(', 'br'], [')', 'br'], [',', 'br'], ['↑', 'op']],
  [['π', 'const'], ['e', 'const'], ['10^', 'op'], ['|x|', 'fx']],
  [['sin', 'fx'], ['cos', 'fx'], ['tan', 'fx'], ['cot', 'fx']],
  [['sec', 'fx'], ['csc', 'fx'], ['asin', 'fx'], ['acos', 'fx']],
  [['atan', 'fx'], ['sinh', 'fx'], ['ln', 'fx'], ['log', 'fx']],
  [['log2', 'fx'], ['exp', 'fx'], ['√', 'fx'], ['ⁿ√', 'fx']],
  [['int', 'fx'], ['x²', 'fx'], ['x³', 'fx'], ['1/x', 'fx']],
  [['%', 'op'], ['!', 'op'], ['mod', 'op'], ['n$', 'op']]
]

/** 函数图像额外的幂塔键（放在表达式键盘之后另起一行） */
export const PLOT_EXTRA = [['↑↑', 'op'], ['↑↑↑', 'op'], ['x', 'var'], ['|', 'br']]

/** 代数键盘（方程求解）：只放 algebra.js 支持的写法，不含 cot/sec/mod 等 */
export const ALG_ROWS = [
  [['7', 'num'], ['8', 'num'], ['9', 'num'], ['÷', 'op']],
  [['4', 'num'], ['5', 'num'], ['6', 'num'], ['×', 'op']],
  [['1', 'num'], ['2', 'num'], ['3', 'num'], ['−', 'op']],
  [['0', 'num'], ['.', 'num'], ['+', 'op'], ['^', 'op']],
  [['(', 'br'], [')', 'br'], [',', 'br'], ['=', 'op']],
  [['π', 'const'], ['e', 'const'], ['√', 'fx'], ['ⁿ√', 'fx']],
  [['|x|', 'fx'], ['x²', 'fx'], ['x³', 'fx'], ['1/x', 'fx']],
  [['sin', 'fx'], ['cos', 'fx'], ['tan', 'fx'], ['ln', 'fx']],
  [['log', 'fx'], ['%', 'op'], ['!', 'op'], ['↑', 'op']]
]

/** 变量行（方程页/图像页按需追加） */
export const VAR_ROWS = [
  [['x', 'var'], ['y', 'var'], ['z', 'var'], ['u', 'var']],
  [['v', 'var'], ['；', 'br'], ['|', 'br'], ['↑', 'op']]
]

/* 方程页自由式（free）的键位：编辑行 + 代数行 + 变量行。
   注意不要再往末尾手拼「x |x| ;」那种行——ALG_ROWS 第 3 行已有 |x|，
   重复键与多出来的一行会把「求解」胶囊挤到键盘底下（2.21.0 的 bug）。 */
export const EQ_ROWS = [EDIT_ROW].concat(ALG_ROWS, [[['x', 'var'], ['y', 'var'], ['z', 'var'], ['；', 'br']]])

/* 方程页系数表单（non-free）用的数字键盘：数字 + 小数点 + 编辑键。
   末格是空占位（dim），只为保持 4 列对齐。 */
export const NUM_ROWS = [
  [['7', 'num'], ['8', 'num'], ['9', 'num'], ['←', 'del']],
  [['4', 'num'], ['5', 'num'], ['6', 'num'], ['C', 'del']],
  [['1', 'num'], ['2', 'num'], ['3', 'num'], ['−', 'op']],
  [['0', 'num'], ['.', 'num'], ['+', 'op'], ['', 'dim']]
]

/* 根据点求函数（点列输入）的键位：数字 + 逗号/分号/括号 */
export const FIT_ROWS = [
  [['◀', 'del'], ['←', 'del'], ['C', 'del'], ['▶', 'del']],
  [['7', 'num'], ['8', 'num'], ['9', 'num'], ['(', 'br']],
  [['4', 'num'], ['5', 'num'], ['6', 'num'], [')', 'br']],
  [['1', 'num'], ['2', 'num'], ['3', 'num'], [',', 'br']],
  [['0', 'num'], ['.', 'num'], ['−', 'op'], [';', 'br']]
]

/** 按钮标签 → 写进表达式的内部写法（长的函数省略左括号也补上） */
export const APPEND = {
  '×': '*', '÷': '/', '−': '-', '√': 'sqrt(', 'ⁿ√': 'root(',
  'x²': '^2', 'x³': '^3', '1/x': '^(-1)',
  'sin': 'sin(', 'cos': 'cos(', 'tan': 'tan(', 'cot': 'cot(',
  'sec': 'sec(', 'csc': 'csc(', 'sinh': 'sinh(',
  'asin': 'asin(', 'acos': 'acos(', 'atan': 'atan(',
  'ln': 'ln(', 'log': 'log(', 'log2': 'log2(', 'exp': 'exp(',
  '|x|': 'abs(', '10^': '*10^', 'int': 'floor(',
  'mod': 'mod(', 'n$': '$', '↑↑': '↑↑', '↑↑↑': '↑↑↑', '；': ';'
}

/** 键的字号档：图标 / 3 字以上 / 2 字 / 1 字 */
export function keyCls(k) {
  if (ICONS[k]) return 't-icon'
  if (k.length >= 3) return 't-key-sm'
  if (k.length === 2) return 't-key-md'
  return 't-key'
}

/** [标签, 分类] → 渲染需要的 {txt, cls, color} */
export function toKeys(entries) {
  const out = []
  for (let i = 0; i < entries.length; i++) {
    const k = entries[i][0], kind = entries[i][1]
    out.push({ txt: k, cls: keyCls(k), color: COLOR[kind] })
  }
  return out
}

/** 把 [标签, 分类] 的行数组变成模板要的 rows（每行 {keys:[...]}） */
export function toRows(rows) {
  const out = []
  for (let i = 0; i < rows.length; i++) out.push({ keys: toKeys(rows[i]) })
  return out
}

/** 按列数把扁平的键列表切成行（用于 5~6 列的数字键盘） */
export function chunkKeys(flat, cols) {
  const out = []
  let cur = []
  for (let i = 0; i < flat.length; i++) {
    cur.push(flat[i])
    if (cur.length === cols) { out.push(cur); cur = [] }
  }
  if (cur.length) out.push(cur)
  return out
}
