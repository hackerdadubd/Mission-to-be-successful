import { normKey, bnDigits, mapHeaders } from './textImport'
import type { RoadmapCategory } from '../db/db'

export type Milestone = {
  id?: number
  title: string
  categoryId?: number
  area: string // ক্যাটাগরির নাম (পুরনো রেকর্ডের সাথে সামঞ্জস্যের জন্য রাখা)
  status: string // ফাঁকা = দেওয়া নেই
  targetDate: string
  notes: string
  source?: string
}

// অবস্থার তালিকা আগের মতোই (শুধু ক্যাটাগরি ডিফল্ট সরানো হয়েছে)
export const MS_STATUSES = ['Idea', 'Planned', 'In progress', 'Done']

export const LIMITS = { cat: 120, type: 60, title: 200, notes: 2000 }

const str = (v: unknown) => (typeof v === 'string' ? v : '')

export function normalizeMilestone(raw: Record<string, unknown>): Milestone {
  return {
    id: typeof raw.id === 'number' ? raw.id : undefined,
    title: str(raw.title),
    categoryId: typeof raw.categoryId === 'number' ? raw.categoryId : undefined,
    area: str(raw.area),
    status: str(raw.status),
    targetDate: str(raw.targetDate),
    notes: str(raw.notes),
    source: str(raw.source) || undefined,
  }
}

export const catNameOf = (m: Milestone, byId: Map<number, RoadmapCategory>): string =>
  (m.categoryId !== undefined ? byId.get(m.categoryId)?.name : undefined) ?? m.area

export const msKey = (catName: string, title: string) => `${normKey(catName)}|${normKey(title)}`

export const mapById = (cats: RoadmapCategory[]) => {
  const m = new Map<number, RoadmapCategory>()
  cats.forEach((c) => { if (c.id !== undefined) m.set(c.id, c) })
  return m
}

/* ---------- তারিখ: লক্ষ্য তারিখ ভবিষ্যতে অনেক দূরেও হতে পারে (২০০০–২১০০) ---------- */

const pad2 = (n: number) => String(n).padStart(2, '0')

export function isValidRoadmapDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return false
  const y = +m[1], mo = +m[2], d = +m[3]
  if (y < 2000 || y > 2100) return false
  const t = new Date(Date.UTC(y, mo - 1, d)) // UTC, তাই টাইমজোনে সরে না
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d
}

export interface DateResult { date?: string; error?: string }

export function parseRoadmapDate(raw: string): DateResult {
  const s = bnDigits(raw).trim()
  const make = (y: number, m: number, d: number): DateResult => {
    const v = `${String(y).padStart(4, '0')}-${pad2(m)}-${pad2(d)}`
    return isValidRoadmapDate(v) ? { date: v } : { error: `তারিখ বৈধ নয় ("${raw}"): বাস্তব তারিখ ও বছর ২০০০–২১০০ হতে হবে` }
  }
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(s)
  if (m) return make(+m[1], +m[2], +m[3])
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?!\d)/.exec(s)
  if (m) {
    const a = +m[1], b = +m[2], y = +m[3]
    if (a > 12) return make(y, b, a)
    if (b > 12) return make(y, a, b)
    if (a === b) return make(y, b, a)
    return { error: `তারিখ অস্পষ্ট ("${raw}", দিন/মাস নাকি মাস/দিন), YYYY-MM-DD লিখুন` }
  }
  return { error: `তারিখ পড়া যায়নি ("${raw}"), YYYY-MM-DD লিখুন` }
}

/* ---------- ফাইল আমদানির পরিকল্পনা (শুধু হিসাব, ডাটাবেসে কিছু লেখে না) ---------- */

export interface RoadmapInput { name: string; sheet?: string; rows: string[][] }
export type OpState = 'new' | 'update' | 'skip'

export interface CatOp {
  key: string; name: string; type?: string
  existing?: RoadmapCategory; state: OpState; changes: string[]
}
export interface MsOp {
  key: string; catKey: string; catName: string; title: string
  status?: string; targetDate?: string; notes?: string
  existing?: Milestone; state: OpState; changes: string[]
}

const ALIAS: Record<string, string[]> = {
  category: ['category_name', 'category name', 'category', 'area', 'ক্যাটাগরি', 'ক্যাটাগরির নাম', 'ক্ষেত্র'],
  type: ['category_type', 'category type', 'type', 'ক্যাটাগরির ধরন', 'ধরন'],
  title: ['milestone_title', 'milestone title', 'milestone', 'title', 'মাইলস্টোন', 'মাইলস্টোনের নাম', 'শিরোনাম'],
  status: ['status', 'অবস্থা'],
  date: ['target_date', 'target date', 'date', 'deadline', 'লক্ষ্য তারিখ', 'তারিখ'],
  notes: ['notes', 'note', 'নোট'],
}

interface CatDraft { name: string; type: string }
interface MsDraft {
  catKey: string; catName: string; title: string
  status?: string; targetDate?: string; notes?: string
}

const short = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n)}…` : s)

export function planImport(inputs: RoadmapInput[], cats: RoadmapCategory[], mss: Milestone[]) {
  const errors: string[] = []
  const warnings: string[] = []
  const catDraft = new Map<string, CatDraft>()
  const msDraft = new Map<string, MsDraft>()

  for (const inp of inputs) {
    const where = inp.sheet ? `${inp.sheet} · ` : ''
    const rows = inp.rows
    if (rows.length < 2) {
      warnings.push(`${where}${inp.name}: হেডারের নিচে কোনো সারি নেই, বাদ দেওয়া হয়েছে`)
      continue
    }
    const idx = mapHeaders(rows[0], ALIAS)
    if (idx.category === undefined) {
      errors.push(`${where}"category_name" কলাম পাওয়া যায়নি। প্রথম সারি হেডার হতে হবে। সমর্থিত: category_name, category_type, milestone_title, status, target_date, notes`)
      continue
    }
    rows.slice(1).forEach((r, i) => {
      if (r.every((c) => c === '')) return
      const ref = `${where}সারি ${i + 2}`
      const g = (k: string) => (idx[k] === undefined ? '' : (r[idx[k]] ?? '').trim())
      const cname = g('category'), ctype = g('type'), title = g('title')
      const st = g('status'), dt = g('date'), nt = g('notes')

      if (!cname) { errors.push(`${ref}: ক্যাটাগরির নাম নেই`); return }
      if (cname.length > LIMITS.cat) { errors.push(`${ref}: ক্যাটাগরির নাম ${LIMITS.cat} অক্ষরের বেশি`); return }
      const ckey = normKey(cname)
      if (!ckey) { errors.push(`${ref}: ক্যাটাগরির নামে অক্ষর বা সংখ্যা নেই ("${cname}")`); return }
      if (ctype.length > LIMITS.type) { errors.push(`${ref}: ক্যাটাগরির ধরন ${LIMITS.type} অক্ষরের বেশি`); return }

      const hasMs = !!(title || st || dt || nt)
      let status: string | undefined
      let date: string | undefined
      if (hasMs) {
        if (!title) { errors.push(`${ref}: মাইলস্টোনের শিরোনাম নেই (অবস্থা/তারিখ/নোট আছে)`); return }
        if (!normKey(title)) { errors.push(`${ref}: শিরোনামে অক্ষর বা সংখ্যা নেই ("${title}")`); return }
        if (title.length > LIMITS.title) { errors.push(`${ref}: শিরোনাম ${LIMITS.title} অক্ষরের বেশি`); return }
        if (nt.length > LIMITS.notes) { errors.push(`${ref}: নোট ${LIMITS.notes} অক্ষরের বেশি`); return }
        if (st) {
          const f = MS_STATUSES.find((x) => normKey(x) === normKey(st))
          if (!f) { errors.push(`${ref}: অবস্থা "${st}" বৈধ নয় (${MS_STATUSES.join(', ')})`); return }
          status = f
        }
        if (dt) {
          const pr = parseRoadmapDate(dt)
          if (pr.error) { errors.push(`${ref}: ${pr.error}`); return }
          date = pr.date
        }
      }

      const cd = catDraft.get(ckey)
      if (!cd) catDraft.set(ckey, { name: cname, type: ctype })
      else if (ctype) {
        if (!cd.type) cd.type = ctype
        else if (cd.type !== ctype) warnings.push(`${ref}: "${cname}"-এর ধরন আগের সারির সাথে মেলেনি, প্রথম মান রাখা হয়েছে`)
      }

      if (hasMs) {
        const mk = `${ckey}|${normKey(title)}`
        const md = msDraft.get(mk)
        if (!md) {
          msDraft.set(mk, { catKey: ckey, catName: cname, title, status, targetDate: date, notes: nt || undefined })
        } else {
          if (status) {
            if (!md.status) md.status = status
            else if (md.status !== status) warnings.push(`${ref}: "${title}"-এর অবস্থা আগের সারির সাথে মেলেনি, প্রথম মান রাখা হয়েছে`)
          }
          if (date) {
            if (!md.targetDate) md.targetDate = date
            else if (md.targetDate !== date) warnings.push(`${ref}: "${title}"-এর তারিখ আগের সারির সাথে মেলেনি, প্রথম মান রাখা হয়েছে`)
          }
          if (nt) {
            if (!md.notes) md.notes = nt
            else if (md.notes !== nt) warnings.push(`${ref}: "${title}"-এর নোট আগের সারির সাথে মেলেনি, প্রথম মান রাখা হয়েছে`)
          }
        }
      }
    })
  }

  const byId = mapById(cats)
  const catByKey = new Map(cats.map((c) => [c.key, c]))
  const existingMs = new Map<string, Milestone>()
  mss.forEach((m) => {
    const k = msKey(catNameOf(m, byId), m.title)
    if (!existingMs.has(k)) existingMs.set(k, m)
  })

  const catOps: CatOp[] = []
  for (const [key, d] of catDraft) {
    const ex = catByKey.get(key)
    const changes: string[] = []
    let state: OpState
    if (!ex) {
      state = 'new'
      if (d.type) changes.push(`ধরন: ${d.type}`)
    } else {
      if (d.type && d.type !== ex.type) changes.push(`ধরন: ${d.type}${ex.type ? ` (আগে "${ex.type}")` : ''}`)
      state = changes.length ? 'update' : 'skip'
    }
    catOps.push({ key, name: ex?.name ?? d.name, type: d.type || undefined, existing: ex, state, changes })
  }

  const msOps: MsOp[] = []
  for (const [key, d] of msDraft) {
    const ex = existingMs.get(key)
    const changes: string[] = []
    let state: OpState
    const catName = catByKey.get(d.catKey)?.name ?? d.catName
    if (!ex) {
      state = 'new'
      if (d.status) changes.push(`অবস্থা: ${d.status}`)
      if (d.targetDate) changes.push(`লক্ষ্য তারিখ: ${d.targetDate}`)
      if (d.notes) changes.push(`নোট: ${short(d.notes, 80)}`)
    } else {
      if (d.status && d.status !== ex.status) changes.push(`অবস্থা: ${d.status}${ex.status ? ` (আগে "${ex.status}")` : ''}`)
      if (d.targetDate && d.targetDate !== ex.targetDate) changes.push(`লক্ষ্য তারিখ: ${d.targetDate}${ex.targetDate ? ` (আগে ${ex.targetDate})` : ''}`)
      if (d.notes && !ex.notes.includes(d.notes)) changes.push(`নোট যোগ: ${short(d.notes, 80)}`)
      if (ex.categoryId === undefined || !byId.has(ex.categoryId)) changes.push('ক্যাটাগরির সাথে সংযুক্ত হবে')
      state = changes.length ? 'update' : 'skip'
    }
    msOps.push({
      key, catKey: d.catKey, catName, title: d.title,
      status: d.status, targetDate: d.targetDate, notes: d.notes, existing: ex, state, changes,
    })
  }

  return { catOps, msOps, errors, warnings }
}