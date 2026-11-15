/**
 * 电路求解适配层测试：串联、并联、开关断路、电流表读数、短路。
 * 求解器来自 circuit-lab（MIT）。
 */
import assert from 'node:assert/strict'
const C = await import('./core/circuit.js')

const results = []
function test(name, fn) {
  try { fn(); results.push({ name, ok: true }) }
  catch (e) { results.push({ name, ok: false, msg: e && e.message }) }
}
function edge(a, b, type, on = true) {
  return { a: Math.min(a, b), b: Math.max(a, b), type: type, on: on }
}
function near(a, b, tol = 1e-6) { assert.ok(Math.abs(a - b) < tol, a + ' != ' + b) }

test('串联：两灯泡 + 开关闭合', () => {
  const edges = [
    edge(0, 1, 'bulb'), edge(1, 2, 'bulb'), edge(2, 3, 'wire'),
    edge(3, 7, 'wire'), edge(7, 11, 'switch'), edge(11, 15, 'wire'),
    edge(15, 14, 'wire'), edge(14, 13, 'battery'), edge(13, 12, 'wire'),
    edge(12, 8, 'wire'), edge(8, 4, 'wire'), edge(4, 0, 'wire'),
  ]
  const r = C.analyzeCircuit(edges)
  assert.equal(r.type, '串联')
  assert.equal(r.powered, true)
  near(r.current, 0.3)
  near(r.readings['0-1'].current, 0.3)
  near(r.readings['1-2'].current, 0.3)
})

test('并联：两灯泡支路', () => {
  const edges = [
    edge(0, 4, 'wire'), edge(4, 8, 'wire'), edge(8, 12, 'wire'),
    edge(3, 7, 'wire'), edge(7, 11, 'wire'), edge(11, 15, 'wire'),
    edge(4, 5, 'wire'), edge(5, 6, 'bulb'), edge(6, 7, 'wire'),
    edge(8, 9, 'wire'), edge(9, 10, 'bulb'), edge(10, 11, 'wire'),
    edge(12, 13, 'switch'), edge(13, 14, 'battery'), edge(14, 15, 'wire'),
  ]
  const r = C.analyzeCircuit(edges)
  assert.equal(r.type, '并联')
  near(r.current, 1.2)
  near(r.readings['5-6'].current, 0.6)
  near(r.readings['9-10'].current, 0.6)
})

test('开关断开 → 断路、无电流', () => {
  const edges = [
    edge(0, 1, 'battery'), edge(1, 5, 'lamp'), edge(5, 4, 'switch', false), edge(4, 0, 'wire'),
  ]
  const r = C.analyzeCircuit(edges)
  assert.equal(r.powered, false)
  assert.equal(r.type, '断路')
  near(r.current, 0, 1e-12)
})

test('电流表读数：串联 0.60A', () => {
  const edges = [
    edge(0, 1, 'battery'), edge(1, 5, 'bulb'), edge(5, 4, 'ammeter'), edge(4, 0, 'wire'),
  ]
  const r = C.analyzeCircuit(edges)
  assert.equal(r.type, '串联')
  near(r.current, 0.6)
  near(r.readings['4-5'].current, 0.6)
  assert.ok(r.readings['4-5'])
})

test('无电源 / 电源短路', () => {
  const none = C.analyzeCircuit([edge(0, 1, 'bulb')])
  assert.equal(none.type, '无电源')
  const short = C.analyzeCircuit([
    edge(0, 1, 'battery'), edge(1, 5, 'wire'), edge(5, 4, 'wire'), edge(4, 0, 'wire'),
  ])
  assert.equal(short.status, 'short')
  assert.equal(short.type, '短路')
})

function e2(a, b, type, over = {}) {
  return Object.assign({ a: Math.min(a, b), b: Math.max(a, b), type: type, on: true, v: null, rev: false, blown: false }, over)
}

test('混联：电阻串联 + 两灯并联', () => {
  const edges = [
    e2(0, 4, 'battery'), e2(0, 1, 'resistor'),
    e2(1, 2, 'lamp'), e2(1, 5, 'wire'), e2(5, 6, 'lamp'), e2(2, 6, 'wire'),
    e2(2, 3, 'wire'), e2(3, 7, 'wire'), e2(7, 11, 'wire'), e2(11, 15, 'wire'),
    e2(15, 14, 'wire'), e2(14, 13, 'wire'), e2(13, 12, 'wire'), e2(12, 8, 'wire'), e2(8, 4, 'wire'),
  ]
  const r = C.analyzeCircuit(edges)
  assert.equal(r.type, '混联')
  assert.equal(r.powered, true)
  near(r.readings['1-2'].current, r.readings['5-6'].current, 1e-9)
})

test('保险丝：超过额定电流报熔断，置位后断路', () => {
  const edges = [
    e2(0, 1, 'battery'), e2(1, 2, 'fuse', { v: 0.1 }), e2(2, 3, 'lamp'), e2(3, 0, 'wire'),
  ]
  const r = C.analyzeCircuit(edges)
  assert.equal(r.blown.length, 1)
  assert.equal(r.blown[0], 1)
  edges[1].blown = true
  const r2 = C.analyzeCircuit(edges)
  assert.equal(r2.powered, false)
  assert.equal(r2.type, '断路')
})

test('反接：极性翻转仍然导通，电流大小不变', () => {
  const edges = [e2(0, 1, 'battery', { rev: true }), e2(1, 5, 'lamp'), e2(5, 4, 'wire'), e2(4, 0, 'wire')]
  const r = C.analyzeCircuit(edges)
  assert.equal(r.powered, true)
  near(Math.abs(r.current), 0.6)
})

test('电压表并联：读数等于被测电压', () => {
  const edges = [
    e2(0, 1, 'battery'), e2(1, 2, 'lamp'), e2(2, 3, 'wire'), e2(3, 0, 'wire'),
    e2(1, 5, 'wire'), e2(2, 6, 'wire'), e2(5, 6, 'voltmeter'),
  ]
  const r = C.analyzeCircuit(edges)
  near(Math.abs(r.readings['5-6'].voltage), 6, 1e-6)
  near(Math.abs(r.current), 0.6)
})

test('电容断路 / 电感短路', () => {
  const cap = C.analyzeCircuit([e2(0, 1, 'battery'), e2(1, 5, 'capacitor'), e2(5, 4, 'wire'), e2(4, 0, 'wire')])
  assert.equal(cap.powered, false)
  const ind = C.analyzeCircuit([e2(0, 1, 'battery'), e2(1, 5, 'inductor'), e2(5, 4, 'wire'), e2(4, 0, 'wire')])
  assert.equal(ind.status, 'short')
})

test('并联电池：两节同向电池并联仍导通', () => {
  const edges = [
    e2(0, 1, 'battery'), e2(4, 5, 'battery'), e2(1, 5, 'wire'), e2(0, 4, 'wire'),
    e2(4, 8, 'wire'), e2(8, 9, 'lamp'), e2(9, 5, 'wire'),
  ]
  const r = C.analyzeCircuit(edges)
  assert.equal(r.powered, true)
  assert.equal(r.type, '并联')
})


test('7×7 网格：节点 id 超过 15 也能求解（半步网格回归）', () => {
  // 旧实现把 junction 写死成 n0..n15，网格扩到 7×7 后 n20 这类端子不存在 → invalid
  const edges = [
    e2(0, 14, 'battery'), e2(14, 28, 'switch'), e2(28, 42, 'wire'),
    e2(42, 44, 'lamp'), e2(44, 30, 'wire'), e2(30, 16, 'wire'),
    e2(16, 2, 'wire'), e2(2, 0, 'wire'),
  ]
  const r = C.analyzeCircuit(edges)
  assert.notEqual(r.status, 'invalid')
  assert.equal(r.type, '串联')
  near(r.current, 0.6)
})

const failed = results.filter(r => !r.ok)
for (const r of results) console.log((r.ok ? '  ✓ ' : '  ✗ ') + r.name + (r.ok ? '' : '  -> ' + r.msg))
console.log('\n' + (results.length - failed.length) + '/' + results.length + ' 通过')
if (failed.length) process.exit(1)
