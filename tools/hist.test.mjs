/**
 * 统一历史的纯函数测试（不碰 storage）
 */
import * as H from './core/hist.js'

let pass = 0, fail = 0
function ok(cond, name) {
  if (cond) { pass++; return }
  fail++
  console.log('  ✗ ' + name)
}
function eq(a, b, name) { ok(a === b, name + ' (期望 ' + b + '，实际 ' + a + ')') }

/* 1. makeEntry 规范化 */
const e1 = H.makeEntry({ k: 'calc', e: '  1 + 2  ', r: ' 3 ', ts: 1700000000000 })
eq(e1.k, 'calc', '保留种类')
eq(e1.e, '1 + 2', '压缩空白并修剪')
eq(e1.r, '3', '结果修剪')
eq(e1.ts, 1700000000000, '保留时间戳')
eq(H.makeEntry(null), null, '空输入返回 null')
eq(H.makeEntry({ k: 'calc' }), null, '没有输入返回 null')
eq(H.makeEntry({ e: 'x' }), null, '没有种类返回 null')
ok(H.makeEntry({ k: 'calc', e: 'x'.repeat(300) }).e.length <= 120, '输入长度有上限')

/* 2. add：新的在前、去重、截断 */
let list = []
list = H.add(list, { k: 'calc', e: '1+1', r: '2', ts: 1 })
list = H.add(list, { k: 'calc', e: '2+2', r: '4', ts: 2 })
eq(list.length, 2, '两条')
eq(list[0].e, '2+2', '新的在最前')
list = H.add(list, { k: 'calc', e: '1+1', r: '2', ts: 3 })
eq(list.length, 2, '同输入同结果只留一条')
eq(list[0].ts, 3, '保留的是最新那条')
list = H.add(list, { k: 'calc', e: '1+1', r: '3', ts: 4 })
eq(list.length, 3, '结果不同视为新记录')

let big = []
for (let i = 0; i < H.MAX + 20; i++) big = H.add(big, { k: 'calc', e: 'x' + i, r: '' + i, ts: i })
eq(big.length, H.MAX, '超过上限被截断')
eq(big[0].e, 'x' + (H.MAX + 19), '截断保留最新')

/* 3. filter / clear */
let l3 = [
  { k: 'calc', e: '1', r: '1', ts: 1 },
  { k: 'eq', e: 'x^2=4', r: 'x=±2', ts: 2 },
  { k: 'calc', e: '2', r: '2', ts: 3 }
]
eq(H.filter(l3, 'calc').length, 2, '按种类筛选')
eq(H.filter(l3, 'all').length, 3, 'all 返回全部')
eq(H.filter(l3, '').length, 3, '空种类返回全部')
eq(H.clear(l3, 'calc').length, 1, '清某一类')
eq(H.clear(l3, 'calc')[0].k, 'eq', '清掉的是 calc')
eq(H.clear(l3, 'all').length, 0, '清全部')
eq(H.clear(l3, '').length, 0, '空参数也清全部')
eq(l3.length, 3, 'clear 不改原数组')

/* 4. merge：去重 + 时间倒序 + 截断 */
const m = H.merge(
  [{ k: 'calc', e: '1+1', r: '2', ts: 10 }],
  [{ k: 'calc', e: '1+1', r: '2', ts: 5 }, { k: 'plot', e: 'sin(x)', r: '', ts: 20 }]
)
eq(m.length, 2, 'merge 去重')
eq(m[0].k, 'plot', 'merge 按时间倒序')
ok(H.merge([], []).length === 0, 'merge 空输入')

/* 5. formatTs / parse */
const t = H.formatTs(new Date(2026, 0, 2, 3, 4).getTime())
eq(t, '01-02 03:04', '时间格式 MM-DD HH:mm')
ok(Array.isArray(H.parse('')) && H.parse('').length === 0, '空串解析成空表')
ok(Array.isArray(H.parse('not json')) && H.parse('not json').length === 0, '坏 JSON 不抛')
eq(H.parse(JSON.stringify(l3)).length, 3, '正常解析')
eq(H.parse(JSON.stringify([{ e: '旧记录', r: '1' }])).length, 0, '没有种类的旧数据被丢弃')
ok(H.parse(Array.isArray([]) ? [] : '') !== null, '返回数组类型')

/* 6. kindName */
eq(H.kindName('calc'), '计算', '种类中文名')
eq(H.kindName('eq'), '方程', '种类中文名 2')
eq(H.kindName('weird'), 'weird', '未知种类原样返回')
eq(H.KINDS.length, 5, '五种来源')

console.log('\nhist: ' + pass + ' passed, ' + fail + ' failed')
if (fail) process.exit(1)
