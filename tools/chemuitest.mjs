/**
 * 化学页「方程式」Tab 的逻辑冒烟测试：把 src/pages/Chemistry/index.ux 的 <script>
 * 抽出来当模块跑，用假的 this 跑 buildEq()/setEqCat()/eqOfElement() 这些方法，
 * 覆盖分类切换、元素过滤、分页边界——这些在真机上是纯逻辑，肉眼看不出来。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..')
const UX = path.join(ROOT, 'src/pages/Chemistry/index.ux')
const TMP = path.join(ROOT, 'src/pages/Chemistry/.chemuitest.mjs')

let pass = 0
let fail = 0
function ok(name, cond, extra) {
  if (cond) pass++
  else {
    fail++
    console.log('  ✗ ' + name + (extra === undefined ? '' : ' -> ' + JSON.stringify(extra)))
  }
}

const src = fs.readFileSync(UX, 'utf8')
const m = src.match(/<script>([\s\S]*?)<\/script>/)
if (!m) throw new Error('Chemistry/index.ux 里没有 <script>')

// 把 .ux 里的相对 import 落到 src/common 下的真实文件，blueos 专有模块换成桩
const js = m[1]
  .replace(/\r/g, '')
  .split('\n')
  .map((line) => {
    const mm = line.match(/^import\s+(.+?)\s+from\s+'(.+)'$/)
    if (!mm) return line
    const [, what, spec] = mm
    if (spec.startsWith('@blueos')) return 'const router = globalThis.__router'
    if (spec.endsWith('core/app.js')) return 'const appGlobal = globalThis.__appGlobal'
    return "import " + what + " from '" + spec.replace(/^\.\.\/\.\.\//, '../../') + "'"
  })
  .join('\n')
fs.writeFileSync(TMP, js, 'utf8')

globalThis.__router = { push() {}, replace() {}, back() {} }
globalThis.__appGlobal = { tap() {}, bind() {}, toast() {} }

const { default: def } = await import(pathToFileURL(TMP).href)
fs.unlinkSync(TMP)

function makePage() {
  const page = {}
  for (const k of Object.keys(def.data)) page[k] = JSON.parse(JSON.stringify(def.data[k]))
  for (const k of Object.keys(def)) {
    if (k === 'data') continue
    if (typeof def[k] === 'function') page[k] = def[k].bind(page)
  }
  page.$app = {}
  return page
}

/* ---------- 1. 分类胶囊 ---------- */
{
  const p = makePage()
  p.buildEqChips()
  ok('9 个胶囊（全部 + 7 类 + 查物质）', p.eqChips.length === 9, p.eqChips.length)
  ok('最后一个是「查物质」', p.eqChips[8].t === '查物质', p.eqChips[8].t)
  // 按元素查询：展开 → 12 个元素；点 Fe → 只剩含 Fe 的；再点一次取消
  p.toggleEqEl()
  ok('展开元素条', p.eqElPick === true, String(p.eqElPick))
  ok('12 个常见元素', p.eqElChips.length === 12, p.eqElChips.length)
  ok('展开后每页 4 条', p.eqCardsH === 212, p.eqCardsH)
  p.setEqEl('Fe')
  ok('元素过滤生效', p.eqFilter === 'Fe', p.eqFilter)
  ok('过滤后条数变少', p.eqPool().length > 0 && p.eqPool().length < 227, p.eqPool().length)
  ok('过滤后让出「只看含…」一行，每页 3 条', p.eqCardsH === 159, p.eqCardsH)
  ok('Fe 胶囊高亮', p.eqElChips.filter(c => c.on === 'eel-on').length === 1, '')
  p.setEqEl('Fe')
  ok('再点一次取消过滤', p.eqFilter === '', p.eqFilter)
  p.toggleEqEl()
  ok('收起元素条', p.eqElPick === false, String(p.eqElPick))
  ok('收起后每页 5 条', p.eqCardsH === 265, p.eqCardsH)
  ok('第一个是「全部」', p.eqChips[0].t === '全部', p.eqChips[0].t)
  ok('默认选中「全部」', p.eqChips[0].on === 'eqchip-on', p.eqChips[0].on)
}

/* ---------- 2. 全部 + 分页 ---------- */
{
  const p = makePage()
  p.buildEqChips()
  p.buildEq()
  ok('全部共 227 条', p.eqPool().length === 227, p.eqPool().length)
  ok('首屏 5 条', p.eqList.length === 5, p.eqList.length)
  ok('页码文本 1-5 / 227', p.eqText === '1-5 / 227', p.eqText)
  ok('首条是中…（第一条方程式）', p.eqList[0].txt.indexOf('=') > 0, p.eqList[0].txt)
  ok('卡片带生成物提示', p.eqList[0].meta.indexOf('生成物') === 0, p.eqList[0].meta)
}

/* ---------- 3. 7 个分类各自的条数 ---------- */
{
  const p = makePage()
  p.buildEqChips()
  const want = [23, 95, 11, 14, 34, 9, 41]
  for (let i = 0; i < 7; i++) {
    p.setEqCat(i)
    ok('分类 ' + i + ' 条数 ' + want[i], p.eqPool().length === want[i], p.eqPool().length)
    ok('分类 ' + i + ' 回到第 1 页', p.eqPage === 0, p.eqPage)
  }
  ok('7 类加起来 227', want.reduce((a, b) => a + b, 0) === 227)
}

/* ---------- 4. 元素过滤（从元素详情跳过来） ---------- */
{
  const p = makePage()
  p.buildEqChips()
  p.eqOfElement('Fe')
  ok('切到方程式 Tab', p.mode === 'eq', p.mode)
  ok('分类置 -1（全部）', p.eqCat === -1, p.eqCat)
  ok('过滤词 = Fe', p.eqFilter === 'Fe', p.eqFilter)
  const n = p.eqPool().length
  ok('含 Fe 有结果', n > 0 && n < 227, n)
  ok('结果里都含 Fe', p.eqList.every((it) => it.txt.indexOf('Fe') >= 0))
  ok('胶囊高亮回到「全部」', p.eqChips[0].on === 'eqchip-on')

  p.clearEqFilter()
  ok('取消过滤后回到 227', p.eqPool().length === 227, p.eqPool().length)
  ok('取消过滤后 eqFilter 为空', p.eqFilter === '', p.eqFilter)
}

/* ---------- 5. 分页边界 ---------- */
{
  const p = makePage()
  p.buildEqChips()
  p.setEqCat(2) // 置换 11 条 → 2 页
  ok('置换第 1 页 5 条', p.eqList.length === 5, p.eqList.length)
  p.eqNext()
  ok('第 2 页 5 条', p.eqList.length === 5, p.eqList.length)
  ok('页码 6-10 / 11', p.eqText === '6-10 / 11', p.eqText)
  p.eqNext()
  ok('第 3 页 1 条', p.eqList.length === 1, p.eqList.length)
  ok('末日 11-11 / 11', p.eqText === '11-11 / 11', p.eqText)
  p.eqNext()
  ok('最后一页再点下一页不动', p.eqText === '11-11 / 11', p.eqText)
  p.eqPrev()
  ok('上一页回到 6-10', p.eqText === '6-10 / 11', p.eqText)
  p.eqPrev()
  ok('再上一页回到 1-5', p.eqText === '1-5 / 11', p.eqText)
  p.eqPrev()
  ok('第一页再点上一页不动', p.eqText === '1-5 / 11', p.eqText)
}

/* ---------- 6. 空结果 ---------- */
{
  const p = makePage()
  p.buildEqChips()
  p.eqOfElement('Zz') // 不存在的符号
  ok('空结果 eqList 为 0', p.eqList.length === 0, p.eqList.length)
  ok('空结果页码文本', p.eqText === '0 条', p.eqText)
}

/* ---------- 7. 「不反应」条目的文案 ---------- */
{
  const p = makePage()
  p.buildEqChips()
  p.setEqCat(-1)
  p.eqFilter = ''
  const all = p.eqPool()
  const neq = all.filter((it) => it.e.indexOf('≠') >= 0)
  ok('有 2 条「不反应」判断', neq.length === 2, neq.length)
  const idx = all.indexOf(neq[0])
  ok('不反应条目能落到某页', idx >= 0, idx)
}


/* ---------- 4. 物质查询（多选 AND） ---------- */
{
  const p = makePage()
  p.buildEqChips()
  p.buildEq()
  ok('默认没有查询', p.eqQ === '', p.eqQ)
  p.toggleSubPick()
  ok('展开物质面板', p.eqPickOn === true, String(p.eqPickOn))
  ok('12 个常见物质', p.eqSubs.length === 12, p.eqSubs.length)
  ok('默认在「常用物质」组', p.eqPGrp === 0, p.eqPGrp)
  p.setPGrp(1)
  ok('切到元素组', p.eqPGrp === 1, p.eqPGrp)
  ok('12 个常见元素', p.eqSubEls.length === 12, p.eqSubEls.length)
  p.setPGrp(0)
  ok('切回物质组', p.eqPGrp === 0, p.eqPGrp)
  ok('面板占位后每页 2 条（大按键）', p.eqCardsH === 106, p.eqCardsH)

  const all = p.eqPool().length
  p.tapSub('NaOH')
  ok('选 NaOH 后 eqQ', p.eqQ === 'NaOH', p.eqQ)
  const n1 = p.eqPool().length
  ok('NaOH 结果变少', n1 > 0 && n1 < all, n1)
  ok('NaOH 结果都含 NaOH', p.eqPool().every(it => it.e.indexOf('NaOH') >= 0), '')
  ok('胶囊高亮', p.eqSubs.filter(c => c.on === 'eqp-chip-on').length === 1, '')

  p.tapSub('H2SO4')
  ok('两个物质用空格拼', p.eqQ === 'NaOH H2SO4', p.eqQ)
  const n2 = p.eqPool().length
  ok('两个物质是 AND（更少）', n2 > 0 && n2 <= n1, n2)
  ok('结果同时含两个物质', p.eqPool().every(it => it.e.indexOf('NaOH') >= 0 && it.e.indexOf('H2SO4') >= 0), '')
  ok('页内条数不超过 2', p.eqList.length <= 2, p.eqList.length)

  p.qPop()
  ok('删一个只退最后一个', p.eqQ === 'NaOH', p.eqQ)
  p.qClear()
  ok('清空查询', p.eqQ === '' && p.eqPickOn === false, p.eqQ)
  ok('清空后回到全部', p.eqPool().length === all, p.eqPool().length)
  ok('清空后每页 5 条', p.eqCardsH === 265, p.eqCardsH)

  // 查询与分类叠加：分类先选「中和」，再查物质，结果应当落在中和里
  p.setEqCat(0)
  p.tapSub('H2SO4')
  const q = p.eqPool()
  ok('查询时忽略分类（全库 AND）', q.length >= 1 && q.every(it => it.e.indexOf('H2SO4') >= 0), q.length)
  p.qClear()
  ok('清空后分类恢复', p.eqPool().length === 23, p.eqPool().length)
}

const total = pass + fail
console.log('chemuitest: ' + pass + '/' + total + ' 通过')
if (fail) process.exit(1)