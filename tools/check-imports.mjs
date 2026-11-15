// 页面脚本里用了 common/core 的导出却没 import —— 这类错误只在运行时炸（ReferenceError），
// 编译、check-ux、单测都看不见，2.14.1 的 loadKey 就是这么把计算器整页打死的。
// 用法：node tools/check-imports.mjs
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..')
const CORE = path.join(ROOT, 'src/common/core')
const PAGES = path.join(ROOT, 'src/pages')

// 1) 收集 core 的导出名
const exportsOf = new Map() // name -> module
for (const f of fs.readdirSync(CORE)) {
  if (!f.endsWith('.js')) continue
  const src = fs.readFileSync(path.join(CORE, f), 'utf8')
  const grab = (re) => {
    let m
    while ((m = re.exec(src))) {
      for (const raw of m[1].split(',')) {
        const name = raw.trim().split(/\s+as\s+/).pop().trim()
        if (/^[A-Za-z_$][\w$]*$/.test(name)) exportsOf.set(name, f)
      }
    }
  }
  grab(/export\s+function\s+([A-Za-z_$][\w$]*)/g)
  grab(/export\s+(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g)
  grab(/export\s*\{([^}]+)\}/g)
}

const problems = []
const pages = fs.readdirSync(PAGES).filter((d) => fs.existsSync(path.join(PAGES, d, 'index.ux')))

for (const page of pages) {
  const file = path.join(PAGES, page, 'index.ux')
  const src = fs.readFileSync(file, 'utf8')
  const m = /<script>([\s\S]*?)<\/script>/.exec(src)
  if (!m) continue
  const script = m[1]

  // 页面 import 了哪些名字
  const imported = new Set()
  for (const im of script.matchAll(/import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g)) {
    const what = im[1].trim()
    const named = /\{([\s\S]*)\}/.exec(what)
    if (named) {
      for (const raw of named[1].split(',')) {
        const name = raw.trim().split(/\s+as\s+/).pop().trim()
        if (name) imported.add(name)
      }
    } else {
      // 默认导入：import appGlobal from '...'
      const name = what.split(',')[0].trim()
      if (name) imported.add(name)
    }
  }

  // 页面自己声明了什么（顶层 + 方法名不查，只查常见声明形式）
  const declared = new Set()
  for (const d of script.matchAll(/\b(?:function|const|let|var)\s+([A-Za-z_$][\w$]*)/g)) declared.add(d[1])
  // 对象字面量里的方法简写：
  //   table(a, b) { ... }
  const KW = new Set(['if', 'for', 'while', 'switch', 'catch', 'return', 'function', 'else', 'do'])
  for (const d of script.matchAll(/^\s{2}([A-Za-z_$][\w$]*)\s*\(/gm)) {
    if (!KW.has(d[1])) declared.add(d[1])
  }

  let body = script.replace(/import\s+[\s\S]*?\s+from\s+['"][^'"]+['"]/g, '')
  // 去掉字符串/模板字面量，避免把 'table' 这类取值当标识符
  body = body.replace(/'(?:\\.|[^'\\])*'/g, "''")
             .replace(/"(?:\\.|[^"\\])*"/g, '""')
             .replace(/`(?:\\.|[^`\\])*`/g, '``')
  for (const [name] of exportsOf) {
    if (imported.has(name) || declared.has(name)) continue
    // 出现位置：前面不能是 . 或字母，后面不能是 :（对象键）
    const re = new RegExp(`(^|[^.\\w$])${name.replace(/\$/g, '\\$')}\\s*(\\(|\\b)`, 'g')
    let hit = false
    let mm
    while ((mm = re.exec(body))) {
      const after = body.slice(mm.index + mm[0].length - 1, mm.index + mm[0].length + 1)
      if (/^[^:]*:/.test(after)) continue
      hit = true
      break
    }
    if (hit) problems.push(`${page}: 用了 ${name}（来自 core/${exportsOf.get(name)}）但没 import`)
  }
}

if (problems.length) {
  console.log('✗ 页面缺少 import：')
  for (const p of problems) console.log('  - ' + p)
  process.exit(1)
}
console.log(`✓ 导入检查通过：${pages.length} 页里用到的 core 导出都已 import`)
