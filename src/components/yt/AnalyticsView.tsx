import { useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { format, parseISO, startOfWeek } from 'date-fns'
import { db, type YtRow } from '../../db/db'
import { CATEGORY_LABELS, FIELDS } from '../../lib/yt/schema'
import RangeInput from './RangeInput'
import PiePanel, { makeSlices } from './PiePanel'

const tip = { background: '#232A38', border: '1px solid #424E5E' }
const NA = <span className="text-xs text-gray-500">Not available (এই দৈনিক ফাইলে নেই, উপরের মোট সামারি দেখুন)</span>
const ratio = ['ctr', 'rpm', 'cpm', 'avgPctViewed', 'avgViewDuration']
const n2 = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })
const short = (s: string) => (s.length > 30 ? `${s.slice(0, 30)}…` : s)

const sumOf = (rows: YtRow[], m: string) => {
  const v = rows.map((r) => r.metrics[m]).filter((x): x is number => x !== undefined)
  return v.length ? v.reduce((a, b) => a + b, 0) : undefined
}
// ওজনযুক্ত গড় (যেমন CTR, ইমপ্রেশন দিয়ে)
const wavg = (rows: YtRow[], m: string, w: string) => {
  const p = rows.filter((r) => r.metrics[m] !== undefined && r.metrics[w] !== undefined)
  const tw = p.reduce((s, r) => s + r.metrics[w], 0)
  return p.length && tw > 0 ? p.reduce((s, r) => s + r.metrics[m] * r.metrics[w], 0) / tw : undefined
}
const val = (v?: number, pre = '') => v === undefined ? NA : <span className="font-bold text-neon">{pre}{n2(v)}</span>
const dur = (s?: number) => s === undefined ? NA :
  <span className="font-bold text-neon">{Math.floor(s / 60)}:{String(Math.round(s % 60)).padStart(2, '0')}</span>

function groupsOf(rows: YtRow[]) {
  const g = new Map<string, YtRow[]>()
  rows.forEach((r) => {
    const k = r.date ? 'দৈনিক (তারিখসহ)' : `${r.dateFrom} → ${r.dateTo}`
    g.set(k, [...(g.get(k) ?? []), r])
  })
  return g
}
const latest = (g: Map<string, YtRow[]>) =>
  [...g.entries()].sort((a, b) => (b[1][0].dateTo || '').localeCompare(a[1][0].dateTo || ''))[0]

function Breakdown({ rows, cat, dim, inRange }: {
  rows: YtRow[]; cat: string; dim: string; inRange: (r: YtRow) => boolean
}) {
  const g = groupsOf(rows.filter((r) => r.category === cat && r.dims[dim]))
  if (g.size === 0) return null
  const [label, list] = latest(g)
  const use = list.filter(inRange)
  const m = ['views', 'engagedViews', 'watchHours', 'viewerPct'].find((k) => use.some((r) => r.metrics[k] !== undefined))
  if (!m) return null
  const agg = new Map<string, number>()
  use.forEach((r) => { if (r.metrics[m] !== undefined) agg.set(r.dims[dim], (agg.get(r.dims[dim]) ?? 0) + r.metrics[m]) })
  const top = [...agg.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
  const max = top[0]?.[1] || 1
  const pie = makeSlices([...agg.entries()], 6, short)
  return (
    <div className="rounded-lg border border-border bg-panel p-4">
      <p className="text-sm font-semibold">{CATEGORY_LABELS[cat] ?? cat} · {FIELDS[dim].label}</p>
      <p className="mb-3 text-[10px] text-gray-500">মেট্রিক: {FIELDS[m].label} · পরিসর: {label}</p>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          {top.map(([k, v]) => (
            <div key={k} className="py-1 text-xs">
              <div className="flex justify-between gap-2"><span className="truncate">{k}</span><span className="text-neon">{n2(v)}</span></div>
              <div className="mt-0.5 h-1.5 rounded bg-border"><div className="h-full rounded bg-neon" style={{ width: `${(v / max) * 100}%` }} /></div>
            </div>
          ))}
        </div>
        <PiePanel slices={pie.slices} total={pie.total} label={FIELDS[m].label} />
      </div>
    </div>
  )
}

const metricOptions = ['views', 'engagedViews', 'watchHours', 'subsGained', 'subsLost', 'impressions', 'ctr', 'revenue', 'rpm']

export default function AnalyticsView() {
  const rows = useLiveQuery(() => db.ytRows.toArray(), [])
  const [range, setRange] = useState<[string, string] | null>(null)
  const [metric, setMetric] = useState('views')
  const [grp, setGrp] = useState<'day' | 'week' | 'month'>('day')
  const [vid, setVid] = useState('')

  if (!rows) return <p className="text-sm text-gray-400">লোড হচ্ছে...</p>
  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-border bg-panel p-4 text-sm text-gray-400">
        ডেটাবেসে কোনো YouTube Studio সারি সংরক্ষিত নেই। "Studio Import" ট্যাবে ফাইল ইমপোর্ট করুন।
      </p>
    )
  }

  // তারিখ-ফিল্টার শুধু তারিখসহ সারিতে প্রযোজ্য; সামারি সারির নিজস্ব পরিসর আছে
  const inRange = (r: YtRow) => !r.date || !range || (r.date >= range[0] && r.date <= range[1])

  const cov = new Map<string, { n: number; from: string; to: string }>()
  rows.forEach((r) => {
    const c = cov.get(r.category) ?? { n: 0, from: r.dateFrom, to: r.dateTo }
    cov.set(r.category, {
      n: c.n + 1,
      from: r.dateFrom && (!c.from || r.dateFrom < c.from) ? r.dateFrom : c.from,
      to: r.dateTo > c.to ? r.dateTo : c.to,
    })
  })

  const ch = rows.filter((r) => r.category === 'channel_daily' && r.date && inRange(r))
  const gained = sumOf(ch, 'subsGained')
  const lost = sumOf(ch, 'subsLost')
  const subsNet = gained !== undefined && lost !== undefined ? gained - lost : undefined

  const bucket = (d: string) => grp === 'day' ? d
    : grp === 'week' ? format(startOfWeek(parseISO(d), { weekStartsOn: 6 }), 'yyyy-MM-dd') : d.slice(0, 7)
  const acc = new Map<string, { s: number; n: number }>()
  ch.forEach((r) => {
    const v = r.metrics[metric]
    if (v === undefined) return
    const b = bucket(r.date)
    const c = acc.get(b) ?? { s: 0, n: 0 }
    acc.set(b, { s: c.s + v, n: c.n + 1 })
  })
  const series = [...acc.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([k, c]) => ({ k, v: Number((ratio.includes(metric) ? c.s / c.n : c.s).toFixed(2)) }))

  const vg = groupsOf(rows.filter((r) => r.category === 'video_performance'))
  const vLabel = vg.has(vid) ? vid : vg.size ? latest(vg)[0] : ''
  const byVideo = new Map<string, YtRow[]>()
  ;(vg.get(vLabel) ?? []).filter(inRange).forEach((r) => {
    const k = r.dims.videoId || r.dims.title
    byVideo.set(k, [...(byVideo.get(k) ?? []), r])
  })
  const videos = [...byVideo.values()].map((vr) => ({
    title: vr[0].dims.title || vr[0].dims.videoId, views: sumOf(vr, 'views'),
    watch: sumOf(vr, 'watchHours'), likes: sumOf(vr, 'likes'), subs: sumOf(vr, 'subsGained'),
    impr: sumOf(vr, 'impressions'), ctr: wavg(vr, 'ctr', 'impressions'), rev: sumOf(vr, 'revenue'),
  })).sort((a, b) => (b.views ?? -1) - (a.views ?? -1))
  const videoPie = makeSlices(
    videos.filter((v) => v.views !== undefined).map((v) => [v.title, v.views as number] as [string, number]),
    6, short)

  const kpi: [string, ReactNode][] = [
    ['Views', val(sumOf(ch, 'views'))],
    ['Engaged views', val(sumOf(ch, 'engagedViews'))],
    ['Watch time (ঘণ্টা)', val(sumOf(ch, 'watchHours'))],
    ['Subscribers gained', val(gained)],
    ['Subscribers lost', val(lost)],
    ['Net subscribers (gained − lost)', val(subsNet)],
    ['Impressions', val(sumOf(ch, 'impressions'))],
    ['CTR % (ইমপ্রেশন-ওজনযুক্ত)', val(wavg(ch, 'ctr', 'impressions'))],
    ['Avg view duration (ভিউ-ওজনযুক্ত)', dur(wavg(ch, 'avgViewDuration', 'views'))],
    ['Estimated revenue (YouTube-এর অনুমান)', val(sumOf(ch, 'revenue'), '$')],
  ]

  return (
    <div className="space-y-6">
      <Breakdown rows={rows} cat="traffic_source" dim="trafficSource" inRange={inRange} />

      <div className="rounded-lg border border-border bg-panel p-4">
        <p className="mb-2 text-sm font-semibold">সংরক্ষিত ডেটার কভারেজ (ডেটাবেসে {rows.length} সারি)</p>
        {[...cov.entries()].map(([c, v]) => (
          <p key={c} className="text-xs text-gray-300">
            {CATEGORY_LABELS[c] ?? c}: <b className="text-neon">{v.n}</b> সারি · {v.from || '—'} → {v.to || '—'}
          </p>
        ))}
        <div className="mt-3">
          <RangeInput label="তারিখ ফিল্টার:" onApply={(a, b) => setRange([a, b])} onClear={() => setRange(null)} />
          {range && <p className="mt-1 text-xs text-neon">ফিল্টার: {range[0]} → {range[1]}</p>}
        </div>
      </div>

      <div>
        <h3 className="mb-2 font-semibold">Channel overview (দৈনিক রিপোর্ট থেকে)</h3>
        {ch.length === 0 ? (
          <p className="text-sm text-gray-500">এই পরিসরে দৈনিক চ্যানেল ডেটা নেই।</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {kpi.map(([l, v]) => (
              <div key={l} className="rounded-lg border border-border bg-panel p-3">
                <p className="text-xs text-gray-400">{l}</p>
                <p className="mt-1 text-lg">{v}</p>
              </div>
            ))}
          </div>
        )}
        <p className="mt-2 text-xs text-gray-500">
          Estimated revenue YouTube-এর অনুমান, আপনার Finance-এর আসল আয় থেকে আলাদা এবং কখনো মেশানো হয় না।
          "Not available" মানে ফাইলে মেট্রিকটি ছিল না, 0 নয়।
        </p>
      </div>

      {ch.length > 0 && (
        <div className="rounded-lg border border-border bg-panel p-4">
          <div className="mb-3 flex flex-wrap gap-2 text-sm">
            <select className="rounded-lg border border-border bg-bg px-2 py-1" value={metric} onChange={(e) => setMetric(e.target.value)}>
              {metricOptions.map((m) => <option key={m} value={m}>{FIELDS[m].label}</option>)}
            </select>
            <select className="rounded-lg border border-border bg-bg px-2 py-1" value={grp}
              onChange={(e) => setGrp(e.target.value as typeof grp)}>
              <option value="day">দৈনিক</option><option value="week">সাপ্তাহিক</option><option value="month">মাসিক</option>
            </select>
            {ratio.includes(metric) && <span className="text-xs text-gray-500">অনুপাত মেট্রিক, গ্রুপে গড় দেখানো হয়</span>}
          </div>
          {series.length === 0 ? <p className="text-sm text-gray-500">এই মেট্রিক ফাইলে নেই (Not available)।</p> : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                {grp === 'day' ? (
                  <LineChart data={series}>
                    <XAxis dataKey="k" stroke="#9BA7AD" fontSize={10} /><YAxis stroke="#9BA7AD" fontSize={11} />
                    <Tooltip contentStyle={tip} />
                    <Line type="monotone" dataKey="v" name={FIELDS[metric].label} stroke="#BD987A" dot={false} strokeWidth={2} />
                  </LineChart>
                ) : (
                  <BarChart data={series}>
                    <XAxis dataKey="k" stroke="#9BA7AD" fontSize={10} /><YAxis stroke="#9BA7AD" fontSize={11} />
                    <Tooltip contentStyle={tip} />
                    <Bar dataKey="v" name={FIELDS[metric].label} fill="#BD987A" radius={[3, 3, 0, 0]} />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      <div className="rounded-lg border border-border bg-panel p-4">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h3 className="font-semibold">Top 10 ভিডিও</h3>
          {vg.size > 0 && (
            <select className="rounded-lg border border-border bg-bg px-2 py-1 text-sm" value={vLabel} onChange={(e) => setVid(e.target.value)}>
              {[...vg.keys()].map((k) => <option key={k}>{k}</option>)}
            </select>
          )}
        </div>
        {videos.length === 0 ? <p className="text-sm text-gray-500">ভিডিও-লেভেল রিপোর্ট ইমপোর্ট করা হয়নি।</p> : (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div className="min-w-0 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-gray-400"><tr>
                  {['ভিডিও', 'Views', 'Watch h', 'Likes', 'Subs', 'Impr.', 'CTR %', 'Est. revenue'].map((h) => <th key={h} className="p-2">{h}</th>)}
                </tr></thead>
                <tbody>
                  {videos.slice(0, 10).map((v) => (
                    <tr key={v.title} className="border-t border-border">
                      <td className="max-w-[16rem] truncate p-2">{v.title}</td>
                      <td className="p-2">{val(v.views)}</td><td className="p-2">{val(v.watch)}</td>
                      <td className="p-2">{val(v.likes)}</td><td className="p-2">{val(v.subs)}</td>
                      <td className="p-2">{val(v.impr)}</td><td className="p-2">{val(v.ctr)}</td>
                      <td className="p-2">{val(v.rev, '$')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PiePanel slices={videoPie.slices} total={videoPie.total} label="Views (ভিডিও অনুযায়ী)" />
          </div>
        )}
        <p className="mt-2 text-[10px] text-gray-500">
          একটি পরিসর বেছে দেখানো হয়, ভিন্ন পরিসরের মোট যোগ করা হয় না (দ্বিগুণ গণনা এড়াতে)।
        </p>
      </div>

      <div className="space-y-3">
        <Breakdown rows={rows} cat="device" dim="device" inRange={inRange} />
        <Breakdown rows={rows} cat="geography" dim="country" inRange={inRange} />
        <Breakdown rows={rows} cat="demographics" dim="age" inRange={inRange} />
        <Breakdown rows={rows} cat="demographics" dim="gender" inRange={inRange} />
        <Breakdown rows={rows} cat="audience_type" dim="viewerType" inRange={inRange} />
        <Breakdown rows={rows} cat="audience_type" dim="subscribedStatus" inRange={inRange} />
        <Breakdown rows={rows} cat="search_terms" dim="searchTerm" inRange={inRange} />
      </div>
    </div>
  )
}