import { ALIAS, FIELDS, KEY_DIMS, norm } from './schema'
import type { RawTable } from './parse'

export type DateOrder = 'DMY' | 'MDY'

const MIN_YEAR = 2005
export const maxYear = () => new Date().getFullYear() + 1

const BN = '০১২৩৪৫৬৭৮৯'
const digits = (s: string) => s.replace(/[০-৯]/g, (d) => String(BN.indexOf(d)))
const pad = (n: number) => String(n).padStart(2, '0')

export function isValidIso(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return false
  const y = +m[1], mo = +m[2], d = +m[3]
  if (y < MIN_YEAR || y > maxYear()) return false
  const t = new Date(Date.UTC(y, mo - 1, d))
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d
}

const iso = (y: number, m: number, d: number) => {
  const s = `${String(y).padStart(4, '0')}-${pad(m)}-${pad(d)}`
  return isValidIso(s) ? s : undefined
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
}
const monthOf = (s: string) => MONTHS[s.slice(0, 3).toLowerCase()]

const SLASH = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?:\D.*)?$/

export function dateAmbiguous(raw: string): boolean {
  const m = SLASH.exec(digits(raw).trim())
  if (!m) return false
  const a = +m[1], b = +m[2]
  return a <= 12 && b <= 12 && a !== b
}

export function dateHint(raw: string): DateOrder | undefined {
  const m = SLASH.exec(digits(raw).trim())
  if (!m) return undefined
  if (+m[1] > 12) return 'DMY'
  if (+m[2] > 12) return 'MDY'
  return undefined
}

export function parseDate(raw: string, order?: DateOrder): string | undefined {
  const s = digits(raw).trim()
  if (!s) return undefined
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(s)
  if (m) return iso(+m[1], +m[2], +m[3])
  m = /^(\d{4})(\d{2})(\d{2})$/.exec(s)
  if (m) return iso(+m[1], +m[2], +m[3])
  m = SLASH.exec(s)
  if (m) {
    const a = +m[1], b = +m[2]
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]
    let day: number, mon: number
    if (a > 12) { day = a; mon = b }
    else if (b > 12) { mon = a; day = b }
    else if (a === b) { day = a; mon = b }
    else if (order === 'DMY') { day = a; mon = b }
    else if (order === 'MDY') { mon = a; day = b }
    else return undefined
    return iso(y, mon, day)
  }
  m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/.exec(s)
  if (m) { const mo = monthOf(m[1]); return mo ? iso(+m[3], mo, +m[2]) : undefined }
  m = /^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})/.exec(s)
  if (m) { const mo = monthOf(m[2]); return mo ? iso(+m[3], mo, +m[1]) : undefined }
  if (/^\d{5}$/.test(s)) {
    const d = new Date(Date.UTC(1899, 11, 30) + Number(s) * 86400000)
    return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())
  }
  return undefined
}

export function parseNum(raw: string): number | undefined {
  const t = digits(raw).trim()
  if (!t || /^(-+|n\/a|na|null|not available)$/i.test(t)) return undefined
  const n = Number(t.replace(/[,\s%$৳€£]/g, ''))
  return Number.isFinite(n) ? n : undefined
}

export function parseDuration(raw: string): number | undefined {
  const t = digits(raw).trim()
  if (t.includes(':')) {
    const parts = t.split(':').map(Number)
    if (parts.some((p) => !Number.isFinite(p))) return undefined
    return parts.reduce((acc, p) => acc * 60 + p, 0)
  }
  return parseNum(t)
}

export interface PlanRow {
  key: string
  date: string
  dims: Record<string, string>
  metrics: Record<string, number>
  extra: Record<string, string>
  category?: string // শুধু চ্যানেল-মোট সারির জন্য
}

export interface ImportPlan {
  fileName: string
  sheet: string
  category: string
  headerRow: number
  headers: string[]
  mapping: (string | null)[]
  dateFrom: string
  dateTo: string
  rows: PlanRow[]
  summary: PlanRow | null
  metricsFound: string[]
  unmapped: string[]
  warnings: string[]
  skippedTotals: number
  invalidDates: number
  duplicatesInFile: number
  needsDateOrder: boolean
  usedOrder?: DateOrder
  modified?: number
}

export interface PlanOptions {
  dateOrder?: DateOrder
  headerRow?: number
  mapping?: (string | null)[]
  range?: [string, string]
}

function detectHeaderRow(rows: string[][]): number {
  let best = 0, bestScore = 0
  for (let i = 0; i < Math.min(10, rows.length); i++) {
    const score = rows[i].filter((c) => ALIAS.has(norm(c))).length
    if (score > bestScore) { best = i; bestScore = score }
  }
  return best
}

export function autoMap(headers: string[]): (string | null)[] {
  const used = new Set<string>()
  return headers.map((h) => {
    const f = ALIAS.get(norm(h)) ?? null
    if (!f || used.has(f)) return null
    used.add(f)
    return f
  })
}

function detectCategory(fields: Set<string>): string {
  const has = (f: string) => fields.has(f)
  if (has('realtimeViews')) return 'realtime'
  if (has('searchTerm')) return 'search_terms'
  if (has('trafficSource')) return 'traffic_source'
  if (has('device')) return 'device'
  if (has('country')) return 'geography'
  if (has('age') || has('gender')) return 'demographics'
  if (has('viewerType') || has('subscribedStatus')) return 'audience_type'
  if (has('videoId') || has('title')) return 'video_performance'
  if (has('date')) return 'channel_daily'
  const hasMetric = [...fields].some((f) => FIELDS[f].kind === 'num' || FIELDS[f].kind === 'duration')
  return hasMetric ? 'totals' : 'unknown'
}

function rangeFromName(name: string): [string, string] | null {
  const m = name.match(/(\d{4}-\d{2}-\d{2}).*?(\d{4}-\d{2}-\d{2})/)
  return m && isValidIso(m[1]) && isValidIso(m[2]) && m[1] <= m[2] ? [m[1], m[2]] : null
}

export function buildPlan(t: RawTable, opts: PlanOptions = {}): ImportPlan | null {
  if (t.rows.length < 2) return null
  const headerRow = opts.headerRow ?? detectHeaderRow(t.rows)
  const headers = t.rows[headerRow] ?? []
  const mapping = opts.mapping ?? autoMap(headers)
  const body = t.rows.slice(headerRow + 1)
  const warnings: string[] = []

  const fields = new Set(mapping.filter((m): m is string => !!m))
  const baseCategory = detectCategory(fields)
  const category =
    fields.has('date') && !['channel_daily', 'unknown', 'realtime'].includes(baseCategory)
      ? `${baseCategory}_daily`
      : baseCategory
  const unmapped = headers.filter((h, i) => !mapping[i] && h !== '')

  const dateCols = mapping.map((m, i) => (m === 'date' || m === 'publishDate' ? i : -1)).filter((i) => i >= 0)
  const rawDates = body.flatMap((r) => dateCols.map((i) => r[i] ?? '')).filter(Boolean)
  const hints = new Set(rawDates.map(dateHint).filter((h): h is DateOrder => !!h))
  const order: DateOrder | undefined = opts.dateOrder ?? (hints.size === 1 ? [...hints][0] : undefined)
  const needsDateOrder = order === undefined && rawDates.some(dateAmbiguous)

  const rows: PlanRow[] = []
  const seen = new Set<string>()
  let skippedTotals = 0, invalidDates = 0, duplicatesInFile = 0
  let totalDraft: Omit<PlanRow, 'key'> | null = null

  const drafts: Omit<PlanRow, 'key'>[] = []
  for (const r of body) {
    if (r.every((c) => c === '')) continue
    const isTotal = /^(total|মোট)$/i.test((r[0] ?? '').trim())
    const dims: Record<string, string> = {}
    const metrics: Record<string, number> = {}
    const extra: Record<string, string> = {}
    let date = ''
    headers.forEach((h, i) => {
      const v = r[i] ?? ''
      const f = mapping[i]
      if (!f) { if (v !== '' && h !== '') extra[h] = v; return }
      const def = FIELDS[f]
      if (f === 'date') {
        const d = parseDate(v, order)
        if (d) date = d; else if (v !== '' && !isTotal) invalidDates++
      } else if (f === 'publishDate') {
        const d = parseDate(v, order)
        if (d) dims[f] = d
      } else if (def.kind === 'dim') {
        if (v !== '') dims[f] = v
      } else {
        const n = def.kind === 'duration' ? parseDuration(v) : parseNum(v)
        if (n !== undefined) metrics[f] = n
      }
    })
    if (isTotal) {
      skippedTotals++
      if (!totalDraft && Object.keys(metrics).length > 0) totalDraft = { date: '', dims: {}, metrics, extra }
      continue
    }
    if (Object.keys(metrics).length === 0 && Object.keys(dims).length === 0 && !date) continue
    drafts.push({ date, dims, metrics, extra })
  }

  const dated = drafts.map((d) => d.date).filter(Boolean).sort()
  let dateFrom = dated[0] ?? '', dateTo = dated[dated.length - 1] ?? ''
  if (!dateFrom) {
    const r = opts.range && isValidIso(opts.range[0]) && isValidIso(opts.range[1]) && opts.range[0] <= opts.range[1]
      ? opts.range : rangeFromName(t.fileName)
    if (r) [dateFrom, dateTo] = r
    else if (!needsDateOrder) warnings.push('তারিখ-পরিসর পাওয়া যায়নি। নিজে দিন, নইলে ওভারল্যাপ ধরা যাবে না।')
  }

  for (const d of drafts) {
    const dimKey = d.date || `${dateFrom}_${dateTo}`
    const key = [category, dimKey, ...KEY_DIMS.map((k) => d.dims[k] ?? '')].join('|')
    if (seen.has(key)) { duplicatesInFile++; continue }
    seen.add(key)
    rows.push({ ...d, key })
  }

  // চ্যানেল-মোট সারি: আলাদা ধরনে, উৎস রিপোর্টসহ, দৈনিক যোগফলে মেশে না
  let summary: PlanRow | null = null
  if (totalDraft && dateFrom) {
    summary = {
      ...(totalDraft as Omit<PlanRow, 'key'>),
      dims: { source: baseCategory },
      category: 'channel_summary',
      key: ['channel_summary', `${dateFrom}_${dateTo}`, baseCategory].join('|'),
    }
  }

  const metricsFound = Array.from(new Set(rows.flatMap((r) => Object.keys(r.metrics))))
  if (needsDateOrder) warnings.push('তারিখ অস্পষ্ট (যেমন 03/04/2026 দিন/মাস নাকি মাস/দিন)। উপরে ক্রম বেছে নিশ্চিত করুন।')
  else if (invalidDates > 0) warnings.push(`${invalidDates}টি তারিখ পড়া যায়নি বা অবৈধ (বছর ${MIN_YEAR}-${maxYear()} ছাড়া)।`)
  if (hints.size === 2) warnings.push('ফাইলে দুই ধরনের তারিখ ক্রম পাওয়া গেছে, ক্রম নিজে বেছে দিন।')
  if (metricsFound.length === 0) warnings.push('কোনো মেট্রিক কলাম চেনা যায়নি। ম্যানুয়াল ম্যাপিং লাগবে।')
  if (duplicatesInFile > 0) warnings.push(`ফাইলের ভেতরেই ${duplicatesInFile}টি ডুপ্লিকেট সারি, প্রথমটি রাখা হয়েছে।`)
  if (summary) warnings.push('"Total" সারি আলাদা চ্যানেল-মোট সামারি হিসেবে সংরক্ষিত হবে (দৈনিক/ভিডিও যোগফলে মেশানো হবে না)।')
  else if (skippedTotals > 0) warnings.push(`${skippedTotals}টি "Total" সারি বাদ (তারিখ-পরিসর বা মেট্রিক ছিল না)।`)
  if (metricsFound.includes('revenue')) warnings.push('Revenue YouTube-এর অনুমানিত (estimated) সংখ্যা, আপনার আসল আয় নয়।')
  if (category === 'realtime') warnings.push('Realtime ডেটা শুধু এক্সপোর্টের মুহূর্তের স্ন্যাপশট।')
  if (category === 'unknown') warnings.push('রিপোর্টের ধরন শনাক্ত হয়নি। ম্যানুয়াল ম্যাপিং দিন।')

  return {
    fileName: t.fileName, sheet: t.sheet, category, headerRow, headers, mapping,
    dateFrom, dateTo, rows, summary, metricsFound, unmapped, warnings,
    skippedTotals, invalidDates, duplicatesInFile,
    needsDateOrder, usedOrder: order, modified: t.modified,
  }
}