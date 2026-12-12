// 页面/内核脚本语法预检：把 <script> 段抽成 .mjs 交给 node --check，
// 把 common/core 的每个模块也过一遍。
// 由来：v2.23.0 的 data 少写一个逗号，静态检查全绿、模拟器整页 createPage 崩溃
// （JSError: cannot read property 'cls' of undefined + 所有 handler must be a function）。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const ROOT = path.resolve(import.meta.dirname, '..')
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ma-syntax-'))
let bad = 0
let n = 0

function check(name, code) {
  n++
  const f = path.join(TMP, 'chk-' + n + '.mjs')
  fs.writeFileSync(f, code, 'utf8')
  try {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' })
  } catch (e) {
    bad++
    const msg = (e.stderr || e.stdout || '').toString().trim() || e.message
    console.log('✗ ' + name)
    console.log('  ' + msg.split('\n').slice(0, 6).join('\n  '))
  }
}

const pagesDir = path.join(ROOT, 'src', 'pages')
for (const d of fs.readdirSync(pagesDir)) {
  const f = path.join(pagesDir, d, 'index.ux')
  if (!fs.existsSync(f)) continue
  const src = fs.readFileSync(f, 'utf8')
  const m = src.match(/<script>([\s\S]*?)<\/script>/)
  if (!m) { console.log('✗ ' + d + ' 找不到 <script>'); bad++; continue }
  check('pages/' + d + '/index.ux', m[1])
}

const coreDir = path.join(ROOT, 'src', 'common', 'core')
for (const f of fs.readdirSync(coreDir)) {
  if (!f.endsWith('.js')) continue
  check('common/core/' + f, fs.readFileSync(path.join(coreDir, f), 'utf8'))
}

fs.rmSync(TMP, { recursive: true, force: true })
if (bad) {
  console.log('\n✗ 语法检查失败：' + bad + ' 个文件（共查 ' + n + ' 个）')
  process.exit(1)
}
console.log('✓ 语法检查通过：' + n + ' 个文件（9 个页面脚本 + ' + (n - 9) + ' 个内核模块）')
