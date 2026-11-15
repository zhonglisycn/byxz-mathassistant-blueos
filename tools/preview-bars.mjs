// 临时校验脚本：用真实 core 计算竖条，渲成 HTML 再截图，确认"合并列"后曲线仍连续
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { plot, columnBars } from '../src/common/core/plot.js'

const W = 402, H = 260, N = 120, BUDGET = Number(process.env.BUDGET || 96)
const curves = [
  { e: 'x^2', c: 'seg-c1', col: '#ff3838' },
  { e: 'sin(x)', c: 'seg-c2', col: '#2ed49a' },
  { e: '1/x', c: 'seg-c3', col: '#f7b336' },
  { e: '2*x+1', c: 'seg-c4', col: '#0972f0' },
  { e: 'sqrt(x)', c: 'seg-c5', col: '#ffffff' }
]
const opt = { xmin: -10, xmax: 10, n: N, w: W, h: H }
let total = 0
const bars = []
for (const cv of curves) {
  const p = plot(cv.e, opt)
  if (!p.ok) continue
  const b = columnBars(p.dots, { w: W, height: H, nPoint: N, maxCols: BUDGET, cls: cv.c })
  total += b.length
  for (const s of b) bars.push({ ...s, col: cv.col })
}
const html = `<!doctype html><meta charset="utf-8"><style>
*{margin:0;padding:0}
html,body{width:432px;height:514px;background:#000;overflow:hidden;font-family:'Microsoft YaHei'}
.plotbox{position:relative;width:${W}px;height:${H}px;margin:40px 15px 0;background:#0d1014;border-radius:22px;overflow:hidden}
.seg{position:absolute;border-radius:1px}
.grid{position:absolute;left:0;width:100%;height:1px;background:#1a1d22}
.lbl{color:#9a9a9a;font-size:18px;margin:14px 15px 0}
</style>
<div class="plotbox">
${bars.map(s => `<div class="seg" style="left:${s.x}px;top:${s.y}px;width:${s.w}px;height:${s.h}px;background:${s.col}"></div>`).join('\n')}
</div>
<div class="lbl">五条曲线 · 每曲线≤${BUDGET} 条 · 共 ${total} 个节点</div>
`
const out = path.join(os.tmpdir(), 'plotbars.html')
fs.writeFileSync(out, html, 'utf8')
console.log(out, 'bars=' + total)
