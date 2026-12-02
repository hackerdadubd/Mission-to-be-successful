import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer,
} from 'recharts'
import { format, parseISO, startOfWeek } from 'date-fns'
import { db, type YtRow } from '../../db/db'
import RangeInput from './RangeInput'
import PiePanel, { makeSlices, PIE_COLORS } from './PiePanel'

const tip = { background: '#232A38', border: '1px solid #424E5E' }
type Grp = 'day' | 'week' | 'month'

const short = (s: string) => (s.length > 26 ? `${s.slice(0, 26)}…` : s)
const bucket = (d: string, g: Grp) =>
  g === 'day' ? d : g === 'week' ? format(startOfWeek(parseISO(d), { weekStartsOn: 6 }), 'yyyy-MM-dd') : d.slice(0, 7)

function Chart({ rows, cat, dim, metric, title, kind, topN, note, range, grp }: {
  rows: YtRow[]; cat: string; dim: string; metric: string; title: string
  kind: 'stack' | 'line'; topN: number; note: string
  range: [string, string] | null; grp: Grp
}) {
  const use = rows.filter((r) =>
    r.category === cat && r.date && r.dims[dim] && r.metrics[metric] !== undefined
    && (!range || (r.date >= range[0] && r.date <= range[1])))

  if (use.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-panel p-4">
        <p className="text-sm font-semibold">{title}</p>
        <p className="mt-2 text-sm text-gray-500">এই পরিসরে ডেটা নেই বা রিপোর্ট ইমপোর্ট করা হয়নি।</p>
      </div>
    )
  }

  const total = new Map<string, number>()
  use.forEach((r) => total.set(r.dims[dim], (total.get(r.dims[dim]) ?? 0) + r.metrics[metric]))
  const sorted = [...total.entries()].sort((a, b) => b[1] - a[1])
  const top = sorted.slice(0, topN).map(([n]) => n)
  const hasOther = sorted.length > topN

  const acc = new Map<string, Record<string, number>>()
  use.forEach((r) => {
    const inTop = top.includes(r.dims[dim])
    if (!inTop && kind === 'line') return
    const k = inTop ? short(r.dims[dim]) : 'Other'
    const b = bucket(r.date, grp)
    const rec = acc.get(b) ?? {}
    rec[k] = (rec[k] ?? 0) + r.metrics[metric]
    acc.set(b, rec)
  })
  const data = [...acc.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, rec]) => ({ k, ...rec }))
  const series = [...top.map(short), ...(kind === 'stack' && hasOther ? ['Other'] : [])]
  const pie = makeSlices(sorted, topN, short)

  return (
    <div className="rounded-lg border border-border bg-panel p-4">
      <p className="text-sm font-semibold">{title}</p>
      <p className="mb-3 text-[10px] text-gray-500">{note}</p>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="h-72 min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            {kind === 'stack' ? (
              <BarChart data={data}>
                <XAxis dataKey="k" stroke="#9BA7AD" fontSize={10} />
                <YAxis stroke="#9BA7AD" fontSize={11} />
                <Tooltip contentStyle={tip} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {series.map((s, i) => <Bar key={s} dataKey={s} stackId="a" fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
              </BarChart>
            ) : (
              <LineChart data={data}>
                <XAxis dataKey="k" stroke="#9BA7AD" fontSize={10} />
                <YAxis stroke="#9BA7AD" fontSize={11} />
                <Tooltip contentStyle={tip} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {series.map((s, i) => (
                  <Line key={s} type="monotone" dataKey={s} stroke={PIE_COLORS[i % PIE_COLORS.length]} dot={false} strokeWidth={2} />
                ))}
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
        <PiePanel slices={pie.slices} total={pie.total} label="Engaged views" />
      </div>
    </div>
  )
}

export default function DailyCharts() {
  const rows = useLiveQuery(
    () => db.ytRows.where('category').anyOf(['traffic_source_daily', 'video_performance_daily']).toArray(), [])
  const [grp, setGrp] = useState<Grp>('week')
  const [range, setRange] = useState<[string, string] | null>(null)

  if (!rows) return <p className="text-sm text-gray-400">লোড হচ্ছে...</p>

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-panel p-4">
        <h3 className="font-semibold">দৈনিক চার্ট (Engaged views)</h3>
        <select className="rounded-lg border border-border bg-bg px-2 py-1 text-sm" value={grp}
          onChange={(e) => setGrp(e.target.value as Grp)}>
          <option value="day">দৈনিক</option><option value="week">সাপ্তাহিক</option><option value="month">মাসিক</option>
        </select>
        <RangeInput label="তারিখ ফিল্টার:" onApply={(a, b) => setRange([a, b])} onClear={() => setRange(null)} />
        {range && <span className="text-xs text-neon">{range[0]} → {range[1]}</span>}
      </div>
      <Chart rows={rows} cat="video_performance_daily" dim="title" metric="engagedViews"
        title="ভিডিও অনুযায়ী Engaged views" kind="line" topN={5} range={range} grp={grp}
        note="Studio-র চার্ট ফাইলে সাধারণত সর্বোচ্চ ৫টি ভিডিও থাকে। এই ভিডিওগুলোর যোগফল চ্যানেলের মোট নয়।" />
      <Chart rows={rows} cat="traffic_source_daily" dim="trafficSource" metric="engagedViews"
        title="ট্র্যাফিক সোর্স অনুযায়ী Engaged views" kind="stack" topN={6} range={range} grp={grp}
        note="শীর্ষ ৬টি সোর্স আলাদা, বাকিগুলো 'Other'। Engaged views সাধারণ Views থেকে আলাদা মেট্রিক।" />
    </div>
  )
}