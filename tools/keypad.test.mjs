/**
 * 键盘单一来源测试：所有页面都必须从 common/core/keypad.js 取行，
 * 且各行「键不重复、每行等长、标签不空（除占位）、都能映射到 APPEND 或自解释」。
 *
 * 为什么要有这一组：2.21.0 的方程页自己在 ALG_ROWS 后面又拼了一行
 * `x |x| ;`，结果 |x| 出现两次、键盘多一行，把「求解」胶囊挤到键盘底下。
 */
import * as K from './core/keypad.js'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

// 测试运行器会把本文件拷到 .ct-<name>/ 下执行；从文件位置回推工程根
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

let pass = 0
let fail = 0
function ok(name, cond, extra) {
  if (cond) { pass++; return }
  fail++
  console.log('  ✗ ' + name + (extra ? '  ' + extra : ''))
}

const PAGES = {
  calc: K.CORE_ROWS,
  plot: K.CORE_ROWS.concat([K.PLOT_EXTRA]),
  eqFree: K.EQ_ROWS,
  eqNum: K.NUM_ROWS,
  fit: K.FIT_ROWS,
  alg: K.ALG_ROWS,
  var: K.VAR_ROWS,
  edit: [K.EDIT_ROW]
}

console.log('============ keypad 键盘单一来源 ============')

for (const name of Object.keys(PAGES)) {
  const rows = PAGES[name]
  const labels = []
  let width = -1
  let widthOK = true
  let empty = null
  for (const row of rows) {
    if (width < 0) width = row.length
    if (row.length !== width) widthOK = false
    for (const cell of row) {
      const txt = cell[0]
      const kind = cell[1]
      labels.push(txt)
      if (txt === '' && kind !== 'dim') empty = kind
    }
  }
  ok(name + ' 每行等长', widthOK, 'width=' + width)
  ok(name + ' 无意外空标签', empty === null, 'kind=' + empty)

  const dup = labels.filter((t, i) => t !== '' && labels.indexOf(t) !== i)
  ok(name + ' 行内无重复键', dup.length === 0, dup.join(','))

  // 每个键要么在 APPEND 里有插入写法，要么是可自解释的单个字符/编辑键
  const missing = labels.filter(t => {
    if (!t || t === '' || K.ICONS[t]) return false
    if (K.APPEND[t] !== undefined) return false
    // 单字符（数字、字母、+ − × ÷ ^ ( ) , ; | ↑ π % ! = 等）本身就是插入文本
    return t.length > 1
  })
  ok(name + ' 键都有插入写法或自解释', missing.length === 0, missing.join(','))
}

// 关键回归：方程自由式键盘里 |x| 只能出现一次，且不再手拼尾行
const eqLabels = []
for (const row of K.EQ_ROWS) for (const cell of row) eqLabels.push(cell[0])
ok('方程键盘 |x| 只出现一次', eqLabels.filter(t => t === '|x|').length === 1,
  'count=' + eqLabels.filter(t => t === '|x|').length)
ok('方程键盘含变量行', eqLabels.indexOf('y') >= 0 && eqLabels.indexOf('z') >= 0)

// 页面不得自带键表
for (const page of ['Calc', 'Eq', 'Mathlab', 'Plot', 'Fit']) {
  const f = path.join(ROOT, 'src', 'pages', page, 'index.ux')
  const src = fs.readFileSync(f, 'utf8')
  ok(page + ' 不自己维护键表', !/const\s+KEY_ROWS\s*=/.test(src))
  if (page !== 'Fit') ok(page + ' 从 keypad 取行', /K\.(toRows|CORE_ROWS|ALG_ROWS|EQ_ROWS|NUM_ROWS|FIT_ROWS|EDIT_ROW|PLOT_EXTRA)/.test(src))
}
ok('Fit 从 keypad 取行', /K\.FIT_ROWS/.test(fs.readFileSync(path.join(ROOT, 'src', 'pages', 'Fit', 'index.ux'), 'utf8')))

console.log('')
if (fail) console.log('✗ ' + fail + ' failed, ' + pass + ' passed')
else console.log('✓ ' + pass + ' passed')
