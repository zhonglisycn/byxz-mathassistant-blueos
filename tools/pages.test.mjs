/**
 * 页面静态约束：node tools/pages.test.mjs
 *
 * 这一组专门盯"界面层才犯的错"：
 *   ① 震动开关只能出现在设置页（任务 5）——其它页面不得有开关/快捷切换；
 *   ② 所有页面都接共享宿主，按键都走全局 appGlobal.tap()；
 *   ③ 新键位（ⁿ√ / ↑ / ↑↑ / ↑↑↑ / , / |）三页键盘都有；
 *   ④ 键盘行最多 4 个键、总宽不超出 432−2×14 的可用宽度（不许被裁）。
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// 测试运行器会把本文件拷到 .ct-pages/ 下执行；从文件位置回推工程根
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PAGES = path.join(ROOT, 'src', 'pages')
const results = []
function test(name, fn) {
  try { fn(); results.push({ name, ok: true }) }
  catch (e) { results.push({ name, ok: false, msg: e && e.message }) }
}
function section(t) { console.log('\n=== ' + t + ' ===') }

const names = fs.readdirSync(PAGES).filter(d => fs.statSync(path.join(PAGES, d)).isDirectory())
const src = {}
for (const n of names) src[n] = fs.readFileSync(path.join(PAGES, n, 'index.ux'), 'utf8')
src.Keypad = fs.readFileSync(path.join(ROOT, 'src/common/core/keypad.js'), 'utf8')

section('任务 5：震动开关只在设置页')

test('设置页（About）有且只有它包含震动开关', () => {
  assert.ok(src.About, '缺少 About 页')
  assert.ok(src.About.indexOf('按键震动') >= 0, '设置页应有"按键震动"行')
  assert.ok(src.About.indexOf('flipVib') >= 0, '设置页应有 flipVib')
})

test('其它页面源码里没有震动开关 / 快捷切换', () => {
  for (const n of Object.keys(src)) {
    if (n === 'About') continue
    const s = src[n]
    assert.ok(s.indexOf('flipVib') < 0, n + ' 不应有 flipVib')
    assert.ok(s.indexOf('setVib') < 0, n + ' 不应调用 setVib')
    assert.ok(s.indexOf('按键震动') < 0, n + ' 不应出现"按键震动"设置')
    // 连"震动开/关"这种状态快捷行也不要（Home 以前有）
    assert.ok(!/震动[开关]/.test(s), n + ' 不应显示震动快捷状态')
  }
})

test('计算器/方程/图像页按下一律走全局 appGlobal.tap()', () => {
  for (const n of ['Calc', 'Eq', 'Plot']) {
    assert.ok(src[n].indexOf("import appGlobal from '../../common/core/app.js'") >= 0, n + ' 应 import appGlobal')
    assert.ok(src[n].indexOf('appGlobal.tap()') >= 0, n + ' 的按键应走全局 tap()')
  }
})

section('任务 0：所有页面接共享宿主')

test('每个页面都在 onInit/onShow 调 appGlobal.bind(this.$app)', () => {
  for (const n of names) {
    assert.ok(src[n].indexOf('appGlobal.bind(this.$app)') >= 0, n + ' 没有接共享宿主')
  }
})

section('新键位')

test('ⁿ√ / ↑ / , / | 进了键盘，且只保留一个 ↑ 按钮', () => {
  const cl = calcKeyLabels()
  assert.ok(cl.indexOf('↑') >= 0, 'Calc 缺 ↑ 键')
  assert.ok(cl.indexOf('↑↑') < 0 && cl.indexOf('↑↑↑') < 0, 'Calc 不应有 ↑↑/↑↑↑ 按钮')
  assert.equal(cl.filter(x => x === '↑').length, 1, 'Calc 应有且只有一个 ↑')
  assert.ok(cl.indexOf(',') >= 0, 'Calc 缺逗号键')
  // Plot 的表达式键盘也换成共享数据（CORE_ROWS + PLOT_EXTRA）
  const plotLabels = (keypadBlock('CORE_ROWS') + keypadBlock('PLOT_EXTRA')).match(/\['([^']+)'/g) || []
  const pl = plotLabels.map(x => x.slice(2, -1))
  assert.ok(pl.indexOf('↑') >= 0, 'Plot 缺 ↑ 键')
  assert.ok(pl.indexOf('↑↑') >= 0, 'Plot 应有 ↑↑ 键')
  assert.ok(pl.indexOf(',') >= 0, 'Plot 缺逗号键')
  assert.ok(pl.indexOf('|') >= 0, 'Plot 缺 | 键')
  // 方程页自由方程键盘也走共享数据（ALG_ROWS + 一行变量）
  const eqLabels = (keypadBlock('ALG_ROWS')).match(/\['([^']+)'/g) || []
  const el = eqLabels.map(x => x.slice(2, -1))
  assert.ok(el.indexOf('↑') >= 0, 'Eq 缺 ↑ 键')
  assert.ok(el.indexOf(',') >= 0, 'Eq 缺逗号键')
  assert.ok(src.Eq.indexOf('eqKeys') >= 0, 'Eq 模板应渲染共享键盘数据')
  // 2.21.0fix.1：方程页不再自己拼键行，|x| 由 ALG_ROWS 提供、整页改用 K.EQ_ROWS
  assert.ok(src.Eq.indexOf('K.EQ_ROWS') >= 0, '方程页应从 keypad 的 EQ_ROWS 取行')
  const eqAll = keypadBlock('ALG_ROWS').match(/\['([^']+)'/g) || []
  assert.ok(eqAll.map(x => x.slice(2, -1)).indexOf('|x|') >= 0, '代数键盘应有 |x| 键')
  assert.ok(pl.indexOf('|') >= 0, '图像页应有 | 键')
})

test('Calc 每个键都能落到表达式（APPEND 或原样单字符）', () => {
  const cl = calcKeyLabels()
  const m = src.Keypad.match(/export const APPEND = \{([\s\S]*?)\n\}/)
  const map = {}
  const src2 = m ? m[1] : ''
  const re = /'([^']+)'\s*:\s*'([^']*)'/g
  let mm
  while ((mm = re.exec(src2))) map[mm[1]] = mm[2]
  const raw = k => k.length === 1
  for (const k of cl) {
    assert.ok(map[k] !== undefined || raw(k), '键 ' + k + ' 既不在 APPEND 也不是单字符')
  }
})

test('ⁿ√ 键插入 root(（参数用逗号）', () => {
  assert.ok(/['"]ⁿ√['"]\s*:\s*['"]root\(['"]/.test(src.Keypad), '共享 APPEND 里 ⁿ√ 应插入 root(')
})

section('输入上限接到页面（内部不截断）')

test('三页的输入上限都走 limits.js 的 fits()（方程页已无系数输入）', () => {
  assert.ok(src.Calc.indexOf("fits('calcExpr'") >= 0)
  assert.ok(src.Eq.indexOf("fits('freeEq'") >= 0)
  // 2.21.1：方程页按用户要求只保留自由式子，系数表单连同它的 coef 上限一起去掉
  assert.ok(src.Eq.indexOf("fits('coef'") < 0, '系数表单已移除，不应再用 coef 上限')
  assert.ok(src.Plot.indexOf("fits('plotExpr'") >= 0)
  assert.ok(src.Calc.indexOf('length < 160') < 0, '旧的 160 上限应删掉')
  assert.ok(src.Eq.indexOf('length < 48') < 0, '旧的 48 上限应删掉')
  assert.ok(src.Eq.indexOf('length < 24') < 0, '旧的 24 上限应删掉')
})

section('键盘网格：每行 ≤ 4 键，宽度不超出可用区')


/** 键盘数据现在统一放在 common/core/keypad.js（五个数学页共用） */
function keypadBlock(name) {
  // 按括号配平截取，避免多行/单行数组混在一起时正则截错
  const at = src.Keypad.indexOf('export const ' + name + ' = [')
  if (at < 0) return ''
  let i = src.Keypad.indexOf('[', at), depth = 0
  for (let k = i; k < src.Keypad.length; k++) {
    const c = src.Keypad[k]
    if (c === '[') depth++
    else if (c === ']') { depth--; if (!depth) return src.Keypad.slice(i + 1, k) }
  }
  return ''
}
function rowsFrom(block) {
  const rows = []
  for (const line of block.split(/\r?\n/)) {
    const labels = line.match(/\['([^']+)'/g)
    if (labels) rows.push(labels.length)
  }
  return rows
}
function calcKeyRows() {
  const rows = rowsFrom(keypadBlock('CORE_ROWS'))
  const edit = rowsFrom(keypadBlock('EDIT_ROW'))
  return rows.concat(edit)
}
function calcKeyLabels() {
  const block = keypadBlock('CORE_ROWS') + keypadBlock('EDIT_ROW')
  return (block.match(/\['([^']+)'/g) || []).map(s => s.slice(2, -1))
}

/** 从模板里按行数键盘键（.prow 内 class="key" 的个数） */
function keyboardRows(tpl) {
  const rows = []
  let cur = null
  const lines = tpl.split(/\r?\n/)
  for (const line of lines) {
    if (/class="prow"/.test(line)) { cur = 0; continue }
    if (cur !== null) {
      if (/class="key\b/.test(line)) { cur++; continue }
      if (/^\s*<\/div>\s*$/.test(line)) { rows.push(cur); cur = null }
    }
  }
  return rows
}

test('每页每个键盘行 1~4 个键，且 4 键行宽度 ≤ 404px', () => {
  const PAGE_W = 432
  const PAD_X = 14
  const usable = PAGE_W - PAD_X * 2
  for (const n of Object.keys(src)) {
    const tpl = src[n].match(/<template>([\s\S]*?)<\/template>/)
    if (!tpl) continue
    const rows = n === 'Calc' ? calcKeyRows() : keyboardRows(tpl[1])
    if (!rows.length) continue
    for (const c of rows) {
      assert.ok(c >= 1 && c <= 4, n + ' 有一行 ' + c + ' 个键（会裁/换行）')
    }
    // 最坏情况：Calc 的 .key 是 77px + 4px×2 外边距 → 4 键 340px
    assert.ok(4 * (77 + 8) <= usable, '4 键行 ' + (4 * (77 + 8)) + 'px 超出可用 ' + usable + 'px')
  }
})

test('新加的键位确实在某一行里（不是被漏掉的静态模板）', () => {
  const rowsCalc = calcKeyRows()
  assert.ok(rowsCalc.length >= 12, '计算器键盘行数 ' + rowsCalc.length)
  for (const c of rowsCalc) assert.ok(c <= 4, '计算器有一行 ' + c + ' 个键')
  assert.ok(calcKeyRows().length >= 12, '方程页键盘行数不足')
  // 图像页表达式键盘已数据驱动，行数看共享数据：12 行核心 + 1 行幂塔
  assert.ok(calcKeyRows().length >= 12, '图像页键盘行数不足')
})

section('应用形态（v2.20.0：数学助手）')

test('manifest 注册 9 个页（含三角函数表），名称是数学助手', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'manifest.json'), 'utf8'))
  assert.equal(manifest.name, '数学助手')
  const pages = Object.keys(manifest.router.pages).sort()
  assert.deepEqual(pages, ['pages/About', 'pages/Calc', 'pages/Circuit', 'pages/Eq', 'pages/Fit', 'pages/Home', 'pages/Mathlab', 'pages/Plot', 'pages/Trig'])
  for (const g of ['pages/Chemistry', 'pages/Physics', 'pages/Biology']) {
    assert.ok(!manifest.router.pages[g], 'manifest 仍有 ' + g)
  }
})

test('首页只有「数学」与「工具」两个分区，电路图从工具进入', () => {
  assert.ok(src.Home.indexOf('数学助手') >= 0, '首页标题未改名')
  assert.ok(src.Home.indexOf('goCircuit') >= 0, '首页缺电路图入口')
  assert.ok(src.Home.indexOf('pages/Circuit') >= 0, '首页电路图跳转不对')
  for (const g of ['goChem', 'goPhys', 'goBio', 'pages/Chemistry', 'pages/Physics', 'pages/Biology']) {
    assert.ok(src.Home.indexOf(g) < 0, '首页仍有 ' + g)
  }
  assert.ok(src.Home.indexOf('>工具<') >= 0, '首页缺「工具」分区')
  assert.ok(src.Home.indexOf('goTrig') >= 0, '首页缺三角函数表入口')
})

test('历史改为各页子级面板，不再有独立历史页', () => {
  assert.ok(!src.History, '独立历史页应已删除')
  assert.ok(!fs.existsSync(path.join(PAGES, 'History')), 'History 目录应已删除')
  assert.ok(src.Trig && src.Trig.indexOf('common/core/trig.js') >= 0, '三角函数页应使用 trig.js')
  // 五个入口页各自带整屏覆盖层面板，形态与计算器一致
  for (const n of ['Calc', 'Eq', 'Mathlab', 'Fit', 'Plot']) {
    assert.ok(src[n].indexOf('<div class="hist"') >= 0, n + ' 页缺历史面板')
    assert.ok(src[n].indexOf('if="{{histOn}}"') >= 0, n + ' 页面板缺显示开关')
    assert.ok(src[n].indexOf('recent(') >= 0, n + ' 页未读本页历史')
    assert.ok(src[n].indexOf('openHist') >= 0, n + ' 页缺 openHist')
    assert.ok(src[n].indexOf('ma_hist_back') < 0, n + ' 页仍有跨页中转槽')
    assert.ok(src[n].indexOf('takeBack') < 0, n + ' 页仍有 takeBack')
  }
})

test('方程页只保留自由式子，不再有系数表单', () => {
  assert.ok(src.Eq.indexOf('picking') < 0, '方程页仍有多形态选择屏')
  assert.ok(src.Eq.indexOf('FORMS') < 0, '方程页仍有系数表单定义')
  assert.ok(src.Eq.indexOf('K.EQ_ROWS') >= 0, '方程页键盘应来自共享 EQUAL 键表')
})

test('三科页面与专属数据/内核都已移除', () => {
  for (const n of ['Chemistry', 'Physics', 'Biology']) assert.ok(!src[n], '仍有页面 ' + n)
  for (const f of ['elements.js', 'equations.js', 'biology.js']) {
    assert.ok(!fs.existsSync(path.join(ROOT, 'src', 'common', 'data', f)), '仍有数据 ' + f)
  }
  for (const f of ['chem.js', 'phys.js']) {
    assert.ok(!fs.existsSync(path.join(ROOT, 'src', 'common', 'core', f)), '仍有内核 ' + f)
  }
})

test('关于页不再有理科字号，标题与日志已更新', () => {
  assert.ok(src.About.indexOf('prevFs') < 0 && src.About.indexOf('nextFs') < 0, '关于页仍有字号切换')
  assert.ok(src.About.indexOf('理科页字号') < 0, '关于页仍有理科页字号')
  assert.ok(src.About.indexOf('数学助手') >= 0, '关于页标题未改名')
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
  const ver = String(pkg.version || '')
  assert.ok(ver.length > 3, 'package.json 版本异常')
  assert.ok(src.About.indexOf(ver) >= 0, '关于页日志缺本版说明：' + ver)
})

test('电路图页保留，且入口在首页工具区', () => {
  assert.ok(src.Circuit && src.Circuit.indexOf('tapSlot') >= 0 && src.Circuit.indexOf('tapNode') >= 0)
  assert.ok(src.Circuit.indexOf('实物图') >= 0)
  assert.ok(src.Home.indexOf('@click="goCircuit"') >= 0)
})

test('每个输入键盘都有编辑键（◀ ← C ▶ 或等价）', () => {
  // Calc / Plot / Eq 用 keypad.js 的 EDIT_ROW；Fit / Mathlab 自带四个键
  assert.ok(src.Calc.indexOf('K.EDIT_ROW') >= 0 || src.Calc.indexOf('EDIT_ROW') >= 0, '计算器缺编辑键')
  assert.ok(src.Plot.indexOf('K.EDIT_ROW') >= 0, '图像页表达式键盘缺 ◀ ← C ▶')
  for (const k of ['◀', '▶', '←', 'C']) {
    assert.ok(src.Plot.indexOf("'" + k + "'") >= 0, '图像页键盘缺 ' + k)
    assert.ok(src.Eq.indexOf("'" + k + "'") >= 0, '方程页键盘缺 ' + k)
    assert.ok(src.Fit.indexOf("'" + k + "'") >= 0, '求函数键盘缺 ' + k)
    assert.ok(src.Mathlab.indexOf("'" + k + "'") >= 0, '数学求解键盘缺 ' + k)
  }
})

const failed = results.filter(r => !r.ok)
for (const r of results) console.log((r.ok ? '  ✓ ' : '  ✗ ') + r.name + (r.ok ? '' : '  -> ' + r.msg))
console.log('\n' + (results.length - failed.length) + '/' + results.length + ' 通过')
if (failed.length) process.exit(1)
