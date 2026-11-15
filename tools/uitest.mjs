/**
 * 页面逻辑冒烟测试：把 src/pages/Circuit/index.ux 的 <script> 抽出来当模块跑，
 * 用一个假的 this 把 build()/tapSplit() 等纯逻辑方法跑一遍。
 * 这样"节点网格、槽位生成、分叉、模板换算"这些几何逻辑也能被测试覆盖到，
 * 而不是只靠肉眼看 mock 图。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..')
const UX = path.join(ROOT, 'src/pages/Circuit/index.ux')
const TMP = path.join(ROOT, 'src/pages/Circuit/.uitest.mjs')

let pass = 0
let fail = 0
function ok(name, cond, extra) {
  if (cond) {
    pass++
  } else {
    fail++
    console.log('  ✗ ' + name + (extra === undefined ? '' : ' -> ' + JSON.stringify(extra)))
  }
}

/* ---------- 把 .ux 的 script 段落成可 import 的模块 ---------- */
const src = fs.readFileSync(UX, 'utf8')
const m = src.match(/<script>([\s\S]*?)<\/script>/)
if (!m) throw new Error('index.ux 里没有 <script>')
const js = m[1]
  .split('\n')
  .filter((l) => !l.trim().startsWith('import router'))
  .join('\n')
  .replace(/^import appGlobal .*$/m, 'const appGlobal = globalThis.__appGlobal')
  .replace(/^import \{ loadKey, saveKey \} .*$/m, 'const loadKey = globalThis.__loadKey\nconst saveKey = globalThis.__saveKey')
  .replace(/^import \{([\s\S]*?)\} from '\.\.\/\.\.\/common\/core\/circuit\.js'$/m, "import {$1} from '../../common/core/circuit.js'")
fs.writeFileSync(TMP, js, 'utf8')

globalThis.__appGlobal = { tap() {}, bind() {} }
globalThis.__DEBUG = !!process.env.DEBUG
 globalThis.__loadKey = (k, cb) => cb(false, '')
globalThis.__saveKey = () => {}

const { default: def } = await import(pathToFileURL(TMP).href)
fs.unlinkSync(TMP)

/* ---------- 造一个"实例"：data + 方法 ---------- */
function makePage() {
  const page = {}
  for (const k of Object.keys(def.data)) page[k] = JSON.parse(JSON.stringify(def.data[k]))
  for (const k of Object.keys(def)) {
    if (k === 'data') continue
    const v = def[k]
    if (typeof v === 'function') page[k] = v.bind(page)
  }
  page.$app = {}
  page.resetNodes()
  if (globalThis.__DEBUG) {
    console.log('nodeSet', page.nodeSet.length, 'nodeMap keys', Object.keys(page.nodeMap).length)
    console.log('hasNode(0)', page.hasNode(0), 'hasNode(2)', page.hasNode(2))
    console.log('adj 0-2', page.adjacent(0, 2), 'nodeAt2', JSON.stringify(page.nodeAt(2)))
  }
  return page
}

/* ---------- 1. 初始网格 ---------- */
{
  const p = makePage()
  ok('初始 16 个节点', p.nodeSet.length === 16, p.nodeSet.length)
  p.build()
  ok('初始 16 个节点渲染', p.nodes.length === 16, p.nodes.length)
  ok('初始 24 个槽位', p.slots.length === 24, p.slots.length)
  ok('空板没有分叉点', p.splitPts.length === 0, p.splitPts.length)
  const n = p.nodeAt(0)
  ok('左上角坐标 54,128', n.x === 54 && n.y === 128, [n.x, n.y])
  p.addNode(48)
  const br = p.nodeAt(48)
  ok('右下角坐标 378,350', br.x === 378 && br.y === 350, [br.x, br.y])
}

/* ---------- 2. 相邻判定 ---------- */
{
  const p = makePage()
  const a = 0          // r0 c0
  const right = 2      // r0 c2
  const down = 14      // r2 c0
  const diag = 16      // r2 c2
  ok('横向相邻', p.adjacent(a, right) === true)
  ok('纵向相邻', p.adjacent(a, down) === true)
  ok('对角不相邻', p.adjacent(a, diag) === false)
  ok('同一节点不相邻', p.adjacent(a, a) === false)
  ok('不存在的节点不相邻', p.adjacent(a, 1) === false)
  ok('中点是 1', p.midOf(a, right) === 1, p.midOf(a, right))
  ok('纵向中点是 7', p.midOf(a, down) === 7, p.midOf(a, down))
  ok('对角没有中点', p.midOf(a, diag) === -1, p.midOf(a, diag))
}

/* ---------- 3. 模板换算到新网格 ---------- */
{
  const p = makePage()
  p.loadTemplate(0)
  ok('模板 0 有边', p.edges.length > 0, p.edges.length)
  const bad = p.edges.filter((e) => !p.hasNode(e.a) || !p.hasNode(e.b))
  ok('模板端点都在初始节点上', bad.length === 0, bad)
  const far = p.edges.filter((e) => !p.adjacent(e.a, e.b))
  ok('模板每条边都相邻', far.length === 0, far)
  ok('模板槽位 24 个', p.slots.length === 24, p.slots.length)
}

/* ---------- 4. 点导线中点分叉 ---------- */
{
  const p = makePage()
  p.edges = [{ a: 0, b: 2, type: 'wire', on: true }]
  p.build()
  ok('没选导线时不显示分叉点', p.splitPts.length === 0, p.splitPts.length)
  p.pick = 'wire'
  p.build()
  ok('一条导线出现 1 个分叉点', p.splitPts.length === 1, p.splitPts.length)
  const mid = p.splitPts[0].i
  ok('分叉点是 1 号格', mid === 1, mid)
  p.tapSplit(mid)
  ok('分叉后节点 +1', p.nodeSet.length === 17, p.nodeSet.length)
  ok('原导线被拆成两条', p.edges.length === 2, p.edges.length)
  ok('两段都是导线', p.edges.every((e) => e.type === 'wire'))
  ok('分叉点不再是候选', p.splitPts.length === 0, p.splitPts.length)
  ok('拆分后仍然导通', p.adjacent(0, mid) && p.adjacent(mid, 2), [p.adjacent(0, mid), p.adjacent(mid, 2)])
  ok('0 和 2 不再相邻', p.adjacent(0, 2) === false)
  // 分叉点把原来一条长导线拆成两个可放元件的槽位
  p.putEdge(0, mid, 'battery')
  ok('分叉后左半段能放电池', p.edges.length === 2 && p.edges.some((e) => e.type === 'battery'), p.edges.map((e) => e.type))
  ok('分叉后槽位 +1（同一条横线能放更多元件）', p.slots.length === 25, p.slots.length)
}

/* ---------- 5. 元件边不出分叉点 ---------- */
{
  const p = makePage()
  p.edges = [{ a: 0, b: 2, type: 'battery', on: true, v: 6 }]
  p.pick = 'wire'
  p.build()
  ok('电池边没有分叉点', p.splitPts.length === 0, p.splitPts.length)
}

/* ---------- 6. 导线不许覆盖元件 ---------- */
{
  const p = makePage()
  p.edges = [{ a: 0, b: 2, type: 'battery', on: true, v: 6 }]
  p.pick = 'wire'
  p.build()
  p.putEdge(0, 2, 'wire')
  ok('放导线不会顶掉电池', p.edges[0].type === 'battery', p.edges[0].type)
  p.putEdge(0, 2, 'lamp')
  ok('放元件会替换', p.edges[0].type === 'lamp', p.edges[0].type)
}

/* ---------- 7. 删除 ---------- */
{
  const p = makePage()
  p.edges = [{ a: 0, b: 2, type: 'wire', on: true }, { a: 2, b: 4, type: 'lamp', on: true, v: 10 }]
  p.build()
  p.putEdge(0, 2, 'erase')
  ok('删除导线', p.edges.length === 1 && p.edges[0].type === 'lamp', p.edges)
  p.tapComp('2-4'.replace('2-4', '2-4'))
}

/* ---------- 8. 量程与超量程 ---------- */
{
  const p = makePage()
  const a06 = { type: 'ammeter', rg: 0 }
  const a3 = { type: 'ammeter', rg: 1 }
  const v3 = { type: 'voltmeter', rg: 0 }
  ok('0.6A 档 0.35A', p.readingText(a06, { current: 0.35 }) === 'I=0.350A', p.readingText(a06, { current: 0.35 }))
  ok('0.6A 档超量程', p.readingText(a06, { current: 1.2 }) === '超量程', p.readingText(a06, { current: 1.2 }))
  ok('3A 档 1.2A 正常', p.readingText(a3, { current: 1.2 }) === 'I=1.20A', p.readingText(a3, { current: 1.2 }))
  ok('3V 档 6V 超量程', p.readingText(v3, { voltage: 6 }) === '超量程', p.readingText(v3, { voltage: 6 }))
  ok('量程文字', p.rangeText(a3) === '3.00A', p.rangeText(a3))
  ok('非仪表没有量程', p.rangeText({ type: 'lamp' }) === '', p.rangeText({ type: 'lamp' }))
  // 面板：切换量程后读数跟着变
  p.edges = [{ a: 0, b: 2, type: 'ammeter', on: true }]
  p.build()
  p.sel = p.edges[0].a + '-' + p.edges[0].b
  const an = p.edges[0]
  an.rg = 1
  ok('切到 3A 档后不再超量程', p.readingText(an, { current: 1.2 }) === 'I=1.20A', p.readingText(an, { current: 1.2 }))
}

/* ---------- 9. 多套存档 ---------- */
{
  const p = makePage()
  p.saves = []
  p.edges = [{ a: 0, b: 2, type: 'battery', on: true, v: 6 }]
  p.pick = 'wire'
  p.build()
  p.saveSlot()
  ok('存了一套', p.saves.length === 1, p.saves.length)
  ok('自动命名 电路1', p.saves[0].n === '电路1', p.saves[0].n)
  ok('存了时间戳', typeof p.saves[0].tm === 'string' && p.saves[0].tm.length > 5, p.saves[0].tm)
  const saved = p.saves[0].e.length
  ok('存的是当前电路', saved === 1, saved)

  // 存第二套（换成灯）
  p.edges = [{ a: 0, b: 2, type: 'lamp', on: true, v: 10 }]
  p.build()
  p.saveSlot()
  ok('存了两套', p.saves.length === 2, p.saves.length)
  ok('第二套叫 电路2', p.saves[1].n === '电路2', p.saves[1].n)

  // 载入第一套
  p.loadSlot(0)
  ok('载入后是电池', p.edges.length === 1 && p.edges[0].type === 'battery', p.edges.map((e) => e.type))
  ok('载入后关掉面板', p.slotView === false)

  // 删除
  p.delSlot(1)
  ok('删掉一套', p.saves.length === 1, p.saves.length)
  ok('删的是电路2', p.saves[0].n === '电路1', p.saves[0].n)

  // 空电路不存
  p.edges = []
  p.build()
  p.saveSlot()
  ok('空电路不存档', p.saves.length === 1, p.saves.length)
}

console.log(`uitest: ${pass}/${pass + fail} 通过`)
if (fail) process.exit(1)
