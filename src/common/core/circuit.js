/**
 * 电路图模型：把 4×4 网格上的“边”翻译成 circuit-lab 求解器的输入，
 * 再把求解结果整理成页面要用的「每条边的读数 + 串/并联判定 + 故障提示」。
 *
 * 求解器在 circuit-solver.js（移植自 circuit-lab，MIT）。这里只做三件事：
 *   ① 元件表（名称/符号/默认值/量程/单位）—— 页面和参数面板共用；
 *   ② 网格边 → 元件 + 导线（每个元件两端各接一条短导线到网格节点）；
 *   ③ 结果整理：读数以 'a-b'（小数在前）为键，串/并/混联按“零阻收缩 + 支路”判定。
 */
import { solveCircuit } from './circuit-solver.js'

/** 旧数据/测试里的 bulb 是 lamp 的别名 */
const ALIAS = { bulb: 'lamp' }

/**
 * 元件表。def=默认值，unit/min/max/step/dec 用于参数面板的可调值与显示，
 * sym 是电路图上给元件编号用的字母（E1、L2…）。
 */
export const PARTS = {
  wire: { name: '导线', sym: '' },
  battery: { name: '电池', sym: 'E', def: 6, unit: 'V', min: 1.5, max: 12, step: 0.5, dec: 1, tip: '多节电池可串联或并联' },
  lamp: { name: '小灯泡', sym: 'L', def: 10, unit: 'Ω', min: 1, max: 50, step: 1, dec: 0, tip: '功率越大灯越亮' },
  resistor: { name: '定值电阻', sym: 'R', def: 10, unit: 'Ω', min: 1, max: 100, step: 1, dec: 0, tip: '阻值固定的电阻' },
  rheostat: { name: '滑动变阻器', sym: 'RV', def: 20, unit: 'Ω', min: 1, max: 100, step: 1, dec: 0, tip: '接入电路的阻值可调' },
  switch: { name: '开关', sym: 'S', tip: '控制这一段电路的通断' },
  ammeter: { name: '电流表', sym: 'A', tip: '串联接入，测这一支路的电流' },
  voltmeter: { name: '电压表', sym: 'V', tip: '并联在被测元件两端测电压' },
  motor: { name: '电动机', sym: 'M', def: 12, unit: 'Ω', min: 2, max: 100, step: 1, dec: 0, tip: '通电转动，功率越大转得越快' },
  bell: { name: '电铃', sym: 'B', def: 30, unit: 'Ω', min: 5, max: 100, step: 1, dec: 0, tip: '通电响铃' },
  buzzer: { name: '蜂鸣器', sym: 'Z', def: 20, unit: 'Ω', min: 5, max: 100, step: 1, dec: 0, tip: '通电发声' },
  heater: { name: '电热丝', sym: 'H', def: 20, unit: 'Ω', min: 1, max: 100, step: 1, dec: 0, tip: '通电发热，功率越大越红' },
  fuse: { name: '保险丝', sym: 'F', def: 1, unit: 'A', min: 0.1, max: 5, step: 0.1, dec: 1, tip: '电流超过额定值会熔断' },
  capacitor: { name: '电容', sym: 'C', def: 100, unit: 'μF', min: 10, max: 1000, step: 10, dec: 0, tip: '直流稳定后视为断路' },
  inductor: { name: '电感', sym: 'Co', def: 100, unit: 'mH', min: 10, max: 1000, step: 10, dec: 0, tip: '直流稳定后视为短路' },
}

/** 元件抽屉里的排列顺序（导线在最前，其余按“电源→用电器→测量→其他”） */
export const PART_ORDER = [
  'wire', 'battery', 'lamp', 'resistor', 'rheostat', 'switch', 'ammeter', 'voltmeter',
  'motor', 'bell', 'buzzer', 'heater', 'fuse', 'capacitor', 'inductor',
]

/** 有阻值的元件：可以调参数 */
export function hasValue(type) {
  const p = PARTS[ALIAS[type] || type]
  return !!(p && p.def !== undefined)
}

export function partOf(type) {
  return PARTS[ALIAS[type] || type] || PARTS.wire
}

export function typeName(type) {
  return partOf(type).name
}

/** 新建一条边；value 只在第一次放上去时取默认值，之后由用户调 */
export function makeEdge(a, b, type) {
  const p = partOf(type)
  const e = { a: a, b: b, type: ALIAS[type] || type, on: true, rev: false, blown: false }
  if (p.def !== undefined) e.v = p.def
  return e
}

const ZERO_TYPES = { wire: 1, ammeter: 1, inductor: 1 }

/** 这一段在电路里等价于“导线”（零阻或理想连接） */
function isZero(e) {
  const t = ALIAS[e.type] || e.type
  if (t === 'wire' || t === 'ammeter' || t === 'inductor') return true
  if (t === 'switch') return e.on !== false
  if (t === 'fuse') return !e.blown
  return false
}

/** 参与“支路”统计的元件（电池单列，电容/电压表算断路支路） */
function isBranch(e) {
  const t = ALIAS[e.type] || e.type
  if (t === 'wire') return false
  if (t === 'switch') return false
  return true
}

function indexOf(edges, a, b) {
  const lo = Math.min(a, b), hi = Math.max(a, b)
  for (let i = 0; i < edges.length; i++) {
    if (Math.min(edges[i].a, edges[i].b) === lo && Math.max(edges[i].a, edges[i].b) === hi) return i
  }
  return -1
}

/**
 * 串/并/混联判定：先用零阻元件把节点“收缩”成超节点，
 * 再看电池与各支路落在哪些超节点之间。
 */
function classify(edges, powered) {
  let hasBattery = false
  const parent = {}
  const find = x => {
    if (parent[x] === undefined) parent[x] = x
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]]
      x = parent[x]
    }
    return x
  }
  const join = (a, b) => {
    const ra = find(a), rb = find(b)
    if (ra !== rb) parent[ra] = rb
  }
  for (const e of edges) {
    if ((ALIAS[e.type] || e.type) === 'battery') hasBattery = true
    if (isZero(e)) join(e.a, e.b)
  }
  if (!hasBattery) return '无电源'
  if (!powered) return '断路'
  const loads = []
  for (const e of edges) {
    if (!isBranch(e)) continue
    const t = ALIAS[e.type] || e.type
    const u = find(e.a), v = find(e.b)
    if (t === 'battery') { loads.push([u, v, 'battery']); continue }
    if (t === 'voltmeter' || t === 'capacitor') continue
    // 零阻元件（电流表、线圈、闭合保险丝）已经收缩进超节点，不再算支路
    if (isZero(e)) continue
    loads.push([u, v, t])
  }
  const realLoads = loads.filter(l => l[2] !== 'battery')
  if (!realLoads.length) return '短路'
  const samePair = (l, r) => (l[0] === r[0] && l[1] === r[1]) || (l[0] === r[1] && l[1] === r[0])
  // 三条及以上支路（含电池）都接在同一对超节点之间 → 并联（两条支路只是一个回路，算串联）
  if (loads.length >= 3 && loads.every(l => samePair(l, loads[0]))) return '并联'
  if (realLoads.length === 1) return '串联'
  // 所有负载都接在同一对超节点之间 → 并联
  if (realLoads.every(l => samePair(l, realLoads[0]))) return '并联'
  // 每个超节点在“电池+支路”上的度数都等于 2 → 单一回路 → 串联
  const deg = {}
  for (const l of loads) {
    deg[l[0]] = (deg[l[0]] || 0) + 1
    deg[l[1]] = (deg[l[1]] || 0) + 1
  }
  let pure = true
  for (const k in deg) if (deg[k] !== 2) pure = false
  if (pure) return '串联'
  return '混联'
}

/**
 * edges: [{a,b,type,v,on,rev,blown}]
 * 返回 { ok, status, type, powered, current, message, readings: {'a-b': {current,voltage,power}}, blown: [边下标] }
 */
export function analyzeCircuit(edges) {
  const junctions = []
  // 节点是 7×7 半步网格（id 最大 48），接线柱只能按真正用到的节点生成，
  // 否则 'n' + 20 这类端子不在 terminals 里，solveCircuit 会直接判 invalid。
  const usedNodes = new Set()
  for (const e of edges) {
    usedNodes.add(e.a)
    usedNodes.add(e.b)
  }
  for (const id of Array.from(usedNodes).sort((x, y) => x - y)) junctions.push({ id: 'n' + id })
  const wires = []
  const comps = []
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i]
    const t = ALIAS[e.type] || e.type
    if (t === 'wire') {
      wires.push({ id: 'w' + i + 'a', a: 'n' + e.a + ':0', b: 'n' + e.b + ':0' })
      continue
    }
    const p = partOf(t)
    const value = e.v !== undefined && e.v !== null && !isNaN(Number(e.v)) ? Number(e.v) : (p.def || 0)
    comps.push({
      id: 'e' + i,
      type: t,
      value: value,
      closed: e.on !== false,
      blown: !!e.blown,
      position: e.pos || 1,
    })
    // 反接：把电池的两根引线对调，正极就跟着换边
    const t0 = e.rev ? ':1' : ':0'
    const t1 = e.rev ? ':0' : ':1'
    wires.push({ id: 'w' + i + 'a', a: 'n' + e.a + ':0', b: 'e' + i + t0 })
    wires.push({ id: 'w' + i + 'b', a: 'e' + i + t1, b: 'n' + e.b + ':0' })
  }
  let r
  try {
    r = solveCircuit(comps, wires, junctions)
  } catch (err) {
    return {
      ok: false, status: 'invalid', type: '无法求解', powered: false, current: 0,
      message: '电路数据有误，请检查元件连接', readings: {}, blown: [],
    }
  }
  const readings = {}
  const blown = []
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i]
    if ((ALIAS[e.type] || e.type) === 'wire') continue
    const cr = r.components && r.components['e' + i]
    if (cr) {
      readings[Math.min(e.a, e.b) + '-' + Math.max(e.a, e.b)] = { current: cr.current, voltage: cr.voltage, power: cr.power }
      // 保险丝超过额定电流 → 熔断
      if (e.type === 'fuse' && !e.blown && Math.abs(cr.current) > (e.v || 1) + 1e-9) blown.push(i)
    }
  }
  let type = classify(edges, !!r.powered)
  if (r.status === 'short') type = '短路'
  return {
    ok: r.status === 'ok',
    status: r.status,
    type: type,
    powered: !!r.powered,
    current: r.current || 0,
    resistance: r.resistance,
    message: r.message || '',
    readings: readings,
    blown: blown,
  }
}

/** 边在读数表里的键（小数在前，和 edges 的 a/b 存储顺序无关） */
export function readingKey(e) {
  return Math.min(e.a, e.b) + '-' + Math.max(e.a, e.b)
}

export function readingOf(analysis, e) {
  return (analysis && analysis.readings && analysis.readings[readingKey(e)]) || { current: 0, voltage: 0, power: 0 }
}

export { indexOf as edgeIndex }
