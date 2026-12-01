import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type YtRow } from '../../db/db'
import { FIELDS } from '../../lib/yt/schema'

const NA = <span className="text-xs text-gray-500">Not available</span>
const PCT = ['avgPctViewed', 'stayedToWatch', 'ctr']
const KEYS = [
  'views', 'engagedViews', 'watchHours', 'avgViewDuration', 'avgPctViewed', 'stayedToWatch',
  'uniqueViewers', 'newViewers', 'returningViewers', 'uniqueReach',
  'subsGained', 'subsLost', 'subsNet', 'likes', 'shares', 'comments', 'impressions', 'ctr',
]

const n2 = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })
function show(k: string, v?: number) {
  if (v === undefined) return NA
  if (k === 'avgViewDuration') {
    return <span className="font-bold text-neon">{Math.floor(v / 60)}:{String(Math.round(v % 60)).padStart(2, '0')}</span>
  }
  return <span className="font-bold text-neon">{n2(v)}{PCT.includes(k) ? '%' : ''}</span>
}

export default function SummaryCard() {
  const rows = useLiveQuery(() => db.ytRows.where('category').equals('channel_summary').toArray(), [])
  const [sel, setSel] = useState('')

  if (!rows) return <p className="text-sm text-gray-400">লোড হচ্ছে...</p>
  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-border bg-panel p-4 text-sm text-gray-400">
        চ্যানেল-মোট সামারি নেই। Table data ফাইল (যার প্রথম সারি "Total") ইমপোর্ট করলে এখানে আসবে।
      </p>
    )
  }

  const groups = new Map<string, YtRow[]>()
  rows.forEach((r) => {
    const k = `${r.dateFrom}|${r.dateTo}`
    groups.set(k, [...(groups.get(k) ?? []), r])
  })
  const keys = [...groups.keys()].sort((a, b) => b.split('|')[1].localeCompare(a.split('|')[1]) || b.localeCompare(a))
  const cur = groups.has(sel) ? sel : keys[0]
  const list = groups.get(cur) ?? []
  const metrics = list.reduce<Record<string, number>>((a, r) => ({ ...a, ...r.metrics }), {})
  const sources = list.map((r) => r.dims.source).join(', ')

  return (
    <div className="space-y-3 rounded-lg border border-neon/40 bg-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-neon">চ্যানেল-মোট সামারি (Studio-র "Total" সারি)</h3>
        {keys.length > 1 && (
          <select className="rounded-lg border border-border bg-bg px-2 py-1 text-sm" value={cur}
            onChange={(e) => setSel(e.target.value)}>
            {keys.map((k) => <option key={k} value={k}>{k.replace('|', ' → ')}</option>)}
          </select>
        )}
      </div>
      <p className="text-xs text-gray-400">পরিসর: {cur.replace('|', ' → ')} · উৎস রিপোর্ট: {sources}</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
        {KEYS.map((k) => (
          <div key={k} className="rounded-lg border border-border bg-bg p-3">
            <p className="text-[11px] text-gray-400">{FIELDS[k].label}</p>
            <p className="mt-1 text-base">{show(k, metrics[k])}</p>
          </div>
        ))}
      </div>
      <p className="text-[10px] text-gray-500">
        এই সংখ্যাগুলো Studio-র নিজের মোট। দৈনিক রিপোর্টের যোগফলের সাথে সামান্য পার্থক্য থাকতে পারে, আমি জোর করে মেলাই না।
        "Not available" মানে ওই ফাইলে মেট্রিকটি ছিল না।
      </p>
    </div>
  )
}