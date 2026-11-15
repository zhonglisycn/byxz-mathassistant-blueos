/**
 * 打包产物检查（跑在 release 之后）
 *
 * 背景：模板里标签配错（例如本该闭合 div 却闭合了 scroll）时，
 * 编译器不会报错，而是把该页的 index.template.json 降级成一个存根
 *   {"styleObjectId": 12345}
 * 真机/模拟器于是报 `JsThread parseDomElement parse json error: no type`
 * 并整页渲染失败。这个检查专门盯这个降级。
 *
 * 同时检查：
 *   - 每页 index.template.json 根节点必须有 type
 *   - release 产物里不应出现 .js.map / .snapshot 之外的调试残留
 *   - rpk 体积上限（超过说明打进了临时目录或 sourcemap）
 *
 * 用法：node tools/check-build.mjs [device-type]
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(process.cwd())
const DEVICE = process.argv[2] || 'watch-square'
const OUT = path.join(ROOT, 'build', DEVICE)
const problems = []

if (!fs.existsSync(OUT)) {
  console.log('✗ 没有找到构建产物目录：build/' + DEVICE + '（先跑一次 release）')
  process.exit(1)
}

// ---- 1. 每页模板必须是真正的 DOM 树，而不是 styleObjectId 存根 ----
const pagesDir = path.join(OUT, 'pages')
let pages = 0
if (fs.existsSync(pagesDir)) {
  for (const name of fs.readdirSync(pagesDir)) {
    const f = path.join(pagesDir, name, 'index.template.json')
    if (!fs.existsSync(f)) continue
    pages++
    const raw = fs.readFileSync(f, 'utf8')
    let json = null
    try { json = JSON.parse(raw) } catch (e) { problems.push(name + '：index.template.json 不是合法 JSON') ; continue }
    if (!json.type) {
      problems.push(name + '：模板被降级成存根（' + raw.slice(0, 60) + '）→ 真机会报 "no type"')
    }
  }
}
if (!pages) problems.push('一个页面模板都没找到，构建可能失败')

// ---- 2. 不该出现的调试残留 ----
const maps = []
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p)
    else if (e.name.endsWith('.map')) maps.push(path.relative(ROOT, p))
  }
}
walk(OUT)
if (maps.length) problems.push('产物里有 ' + maps.length + ' 个 .js.map（应无，用 -f 强制重建）：' + maps[0])

// ---- 3. rpk 体积 ----
const rel = path.join(ROOT, 'dist', DEVICE, 'release')
let rpk = null
if (fs.existsSync(rel)) {
  const list = fs.readdirSync(rel).filter(f => f.endsWith('.rpk')).sort()
  if (list.length) rpk = path.join(rel, list[list.length - 1])
}
const LIMIT = 700 * 1024
let size = 0
if (rpk) {
  size = fs.statSync(rpk).size
  if (size > LIMIT) problems.push('rpk 偏大：' + size + ' B（> ' + LIMIT + '），多半打进了 .ct-* / .plotmock / sourcemap')
}

if (!problems.length) {
  console.log('✓ 产物检查通过：' + pages + ' 页模板都是完整 DOM 树，rpk ' + size + ' B')
} else {
  for (const p of problems) console.log('✗ ' + p)
  process.exit(1)
}
