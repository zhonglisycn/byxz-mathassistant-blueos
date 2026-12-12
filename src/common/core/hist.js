/**
 * 统一历史：计算/求解/方程/拟合/图像共用一个存储键
 *
 * 为什么不分页各存一份：
 *   ① 历史页要按种类筛选、跨页回填，分成五个键就得五次读盘；
 *   ② 用户在某一页找不到自己刚算的东西，是这类工具最常见的抱怨；
 *   ③ 单键整体读写，删除/清空不会出现"某个键忘了删"的半状态。
 *
 * 一条记录：{ k: 种类, e: 输入, r: 结果, ts: 毫秒时间戳 }
 * 存储用字符串数组而不是对象，是为了让老版本的 ma_calc_hist 能平滑并进来。
 *
 * 纯函数（add/filter/clear/merge/formatTs）与存储（load/record/save）分开，
 * 便于 tools/hist.test.mjs 不依赖 storage 直接测。
 */
import { saveKey, loadKey } from './util.js'

export const KEY = 'ma_hist'
export const MAX = 120

export const KINDS = [
  { k: 'calc', name: '计算' },
  { k: 'solve', name: '求解' },
  { k: 'eq', name: '方程' },
  { k: 'fit', name: '拟合' },
  { k: 'plot', name: '图像' }
]

/** 种类中文名；未知种类原样返回，避免脏数据把整行弄空 */
export function kindName(k) {
  for (let i = 0; i < KINDS.length; i++) {
    if (KINDS[i].k === k) return KINDS[i].name
  }
  return String(k || '')
}

function clean(s, n) {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1) + '…' : t
}

/** 把任意来源的一条整理成规范记录；不合格返回 null */
export function makeEntry(e) {
  if (!e || typeof e !== 'object') return null
  const k = String(e.k || '')
  const text = clean(e.e, 120)
  if (!k || !text) return null
  return {
    k: k,
    e: text,
    r: clean(e.r, 120),
    ts: typeof e.ts === 'number' && isFinite(e.ts) ? e.ts : Date.now()
  }
}

/**
 * 追加一条：新的在最前；同种类的"同输入同结果"只保留最新一条
 * （反复按 = 不该刷出十条一模一样的记录）
 */
export function add(list, entry) {
  const one = makeEntry(entry)
  const arr = (Array.isArray(list) ? list : []).filter(function (x) { return !!makeEntry(x) })
  if (!one) return arr.slice(0, MAX)
  const out = [one]
  for (let i = 0; i < arr.length; i++) {
    const it = makeEntry(arr[i])
    if (it.k === one.k && it.e === one.e && it.r === one.r) continue
    out.push(it)
    if (out.length >= MAX) break
  }
  return out
}

/** 按种类筛选；k 为空/全部时返回全部 */
export function filter(list, k) {
  const arr = (Array.isArray(list) ? list : []).filter(function (x) { return !!makeEntry(x) })
  if (!k || k === 'all') return arr
  return arr.filter(function (x) { return x.k === k })
}

/** 清空（k 为空/全部时清全部，否则只清该种类） */
export function clear(list, k) {
  const arr = (Array.isArray(list) ? list : []).filter(function (x) { return !!makeEntry(x) })
  if (!k || k === 'all') return []
  return arr.filter(function (x) { return x.k !== k })
}

/** 合并两批记录（老数据迁移用）：以 e+r+k 去重，按时间倒序，截断到 MAX */
export function merge(a, b) {
  const out = []
  const seen = {}
  const push = function (x) {
    const it = makeEntry(x)
    if (!it) return
    const key = it.k + '\u0001' + it.e + '\u0001' + it.r
    if (seen[key]) return
    seen[key] = 1
    out.push(it)
  }
  const list = (Array.isArray(b) ? b : []).concat(Array.isArray(a) ? a : [])
  for (let i = 0; i < list.length; i++) push(list[i])
  out.sort(function (x, y) { return y.ts - x.ts })
  return out.slice(0, MAX)
}

function pad2(n) { return n < 10 ? '0' + n : String(n) }

/** 时间戳 → 「MM-DD HH:mm」，给列表右侧用 */
export function formatTs(ts) {
  const d = new Date(typeof ts === 'number' && isFinite(ts) ? ts : Date.now())
  return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' +
    pad2(d.getHours()) + ':' + pad2(d.getMinutes())
}

/** 安全反序列化：老版本可能存了字符串数组或纯文本 */
export function parse(raw) {
  if (!raw) return []
  if (Array.isArray(raw)) return merge(raw, [])
  if (typeof raw !== 'string') return []
  let v = null
  try { v = JSON.parse(raw) } catch (e) { return [] }
  if (!Array.isArray(v)) return []
  return merge(v, [])
}

/* ------------------------------------------------------------------ */
/* 存储（页面直接用这三个）                                            */
/* ------------------------------------------------------------------ */

/** 读全部（回调 (list)） */
export function load(cb) {
  loadKey(KEY, function (ok, v) {
    cb(ok ? parse(v) : [])
  })
}

/** 覆盖写 */
export function save(list, cb) {
  let ok = false
  try {
    saveKey(KEY, JSON.stringify(Array.isArray(list) ? list : []), function (r) { ok = r !== false })
  } catch (e) { ok = false }
  if (cb) cb(ok)
}

/** 追加一条（读-改-写；量小，一次读盘可接受） */
export function record(kind, expr, result) {
  loadKey(KEY, function (ok, v) {
    const list = add(ok ? parse(v) : [], { k: kind, e: expr, r: result })
    try { saveKey(KEY, JSON.stringify(list), null) } catch (e) { /* 存不下不影响计算 */ }
  })
}

/** 读某一类最近记录（最新在前，最多 20 条），供各页页内历史面板使用 */
export function recent(kind, cb) {
  load(function (list) {
    const arr = []
    const src = list || []
    for (let i = 0; i < src.length; i++) {
      const it = src[i]
      if (!it || it.k !== kind || !it.e) continue
      arr.push({ e: it.e, r: it.r || '', t: formatTs(it.ts) })
      if (arr.length >= 20) break
    }
    if (cb) cb(arr)
  })
}
