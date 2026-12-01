import { useState } from 'react'
import { Download } from 'lucide-react'
import { db, type YtRow } from '../../db/db'
import { FIELDS } from '../../lib/yt/schema'
import { download, toCsv } from '../../lib/download'
import { todayStr } from '../../lib/dates'

const metricName = (k: string) =>
  FIELDS[k] ? `${FIELDS[k].label}${FIELDS[k].kind === 'duration' ? ' (sec)' : ''}` : k
const dimName = (k: string) => FIELDS[k]?.label ?? k

const flat = (r: YtRow) => ({
  ...Object.fromEntries(Object.entries(r.dims).map(([k, v]) => [dimName(k), v])),
  ...Object.fromEntries(Object.entries(r.metrics).map(([k, v]) => [metricName(k), v])),
})

const ADD = ['views', 'engagedViews', 'watchHours', 'subsGained', 'subsLost', 'impressions', 'revenue']

export default function ExportPanel() {
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const ok = (m: string) => { setErr(''); setMsg(m) }
  const bad = (m: string) => { setMsg(''); setErr(m) }

  async function all() {
    const [rows, imps] = await Promise.all([db.ytRows.toArray(), db.ytImports.toArray()])
    if (rows.length === 0) return bad('এক্সপোর্ট করার মতো ইমপোর্ট করা ডেটা নেই।')
    const file = new Map(imps.map((i) => [i.id, i.fileName]))
    const out = rows.map((r) => ({
      category: r.category, date: r.date, date_from: r.dateFrom, date_to: r.dateTo,
      source_file: file.get(r.importId) ?? '', ...flat(r),
      extra_columns: Object.keys(r.extra).length ? JSON.stringify(r.extra) : '',
    }))
    download(`youtube-analytics-${todayStr()}.csv`, toCsv(out), 'text/csv;charset=utf-8')
    ok(`${out.length}টি সারি এক্সপোর্ট হয়েছে।`)
  }

  async function videos() {
    const rows = await db.ytRows.where('category').equals('video_performance').toArray()
    if (rows.length === 0) return bad('ভিডিও পারফরম্যান্স রিপোর্ট ইমপোর্ট করা নেই।')
    const out = rows.map((r) => ({ range: `${r.dateFrom} → ${r.dateTo}`, ...flat(r) }))
    download(`video-performance-${todayStr()}.csv`, toCsv(out), 'text/csv;charset=utf-8')
    ok(`${out.length}টি ভিডিও-সারি এক্সপোর্ট হয়েছে।`)
  }

  async function summary(by: 'month' | 'year') {
    const rows = (await db.ytRows.where('category').equals('channel_daily').toArray()).filter((r) => r.date)
    if (rows.length === 0) return bad('দৈনিক চ্যানেল রিপোর্ট (Date কলামসহ) ইমপোর্ট করা নেই।')
    const g = new Map<string, YtRow[]>()
    rows.forEach((r) => {
      const k = r.date.slice(0, by === 'month' ? 7 : 4)
      g.set(k, [...(g.get(k) ?? []), r])
    })
    const out = [...g.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([period, list]) => {
      const row: Record<string, unknown> = { period, days_with_data: new Set(list.map((r) => r.date)).size }
      for (const m of ADD) {
        const v = list.map((r) => r.metrics[m]).filter((x): x is number => x !== undefined)
        row[metricName(m)] = v.length ? Number(v.reduce((a, b) => a + b, 0).toFixed(4)) : undefined
      }
      const p = list.filter((r) => r.metrics.ctr !== undefined && r.metrics.impressions !== undefined)
      const w = p.reduce((s, r) => s + r.metrics.impressions, 0)
      row['CTR % (impressions-weighted)'] = w > 0
        ? Number((p.reduce((s, r) => s + r.metrics.ctr * r.metrics.impressions, 0) / w).toFixed(2))
        : undefined
      return row
    })
    download(`youtube-${by}ly-summary-${todayStr()}.csv`, toCsv(out), 'text/csv;charset=utf-8')
    ok(`${out.length}টি ${by === 'month' ? 'মাসের' : 'বছরের'} সামারি এক্সপোর্ট হয়েছে। খালি ঘর = ফাইলে মেট্রিক ছিল না।`)
  }

  async function json() {
    const tables = {
      videos: await db.videos.toArray(),
      ytImports: await db.ytImports.toArray(),
      ytRows: await db.ytRows.toArray(),
    }
    download(
      `youtube-tracker-backup-${todayStr()}.json`,
      JSON.stringify({ app: 'hacker-dadu-bd', version: 1, exportedAt: new Date().toISOString(), tables }, null, 2),
      'application/json',
    )
    ok('YouTube Tracker ব্যাকআপ ডাউনলোড হয়েছে (হাতে লেখা ভিডিও রেকর্ড + ইমপোর্ট করা অ্যানালিটিক্স)।')
  }

  const btn = 'flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm hover:border-neon'
  return (
    <div className="space-y-3 rounded-lg border border-border bg-panel p-4">
      <h3 className="font-semibold">এক্সপোর্ট</h3>
      <div className="flex flex-wrap gap-2">
        <button className={btn} onClick={all}><Download size={14} /> সব ইমপোর্ট করা অ্যানালিটিক্স (CSV)</button>
        <button className={btn} onClick={videos}><Download size={14} /> ভিডিও পারফরম্যান্স (CSV)</button>
        <button className={btn} onClick={() => summary('month')}><Download size={14} /> মাসিক সামারি (CSV)</button>
        <button className={btn} onClick={() => summary('year')}><Download size={14} /> বার্ষিক সামারি (CSV)</button>
        <button className={btn} onClick={json}><Download size={14} /> YouTube ব্যাকআপ (JSON)</button>
      </div>
      {msg && <p className="text-sm text-neon">{msg}</p>}
      {err && <p className="text-sm text-danger">{err}</p>}
      <p className="text-[10px] text-gray-500">
        মাসিক/বার্ষিক সামারি শুধু দৈনিক চ্যানেল রিপোর্ট থেকে হয়। Revenue (থাকলে) YouTube-এর অনুমান, আপনার আসল আয় নয়।
        JSON ব্যাকআপ Settings & Backup-এর "রিস্টোর" দিয়ে ফেরানো যায়, এতে শুধু এই তিনটি টেবিল প্রতিস্থাপিত হয়।
      </p>
    </div>
  )
}