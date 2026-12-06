/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Download, Printer } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import {
  format, parseISO, startOfWeek, endOfWeek, startOfMonth, endOfMonth,
  startOfYear, endOfYear, differenceInCalendarDays,
} from 'date-fns'
import { db } from '../db/db'
import { todayStr, fmtMinutes, countLines } from '../lib/dates'
import { download, toCsv } from '../lib/download'
import { normalizeSkill, summarizeSkills } from '../lib/skills'

type Period = 'day' | 'week' | 'month' | 'year' | 'all'
type R = Record<string, any>

const labels: Record<Period, string> = {
  day: 'দৈনিক', week: 'সাপ্তাহিক', month: 'মাসিক', year: 'বার্ষিক', all: 'সব সময়',
}

function range(p: Period, ref: string): [string, string] {
  const d = parseISO(ref)
  const f = (x: Date) => format(x, 'yyyy-MM-dd')
  if (p === 'day') return [ref, ref]
  if (p === 'week') return [f(startOfWeek(d, { weekStartsOn: 6 })), f(endOfWeek(d, { weekStartsOn: 6 }))]
  if (p === 'month') return [f(startOfMonth(d)), f(endOfMonth(d))]
  if (p === 'year') return [f(startOfYear(d)), f(endOfYear(d))]
  return ['0000-01-01', '9999-12-31']
}

const input =
  'rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-neon'

export default function Reports() {
  const [period, setPeriod] = useState<Period>('month')
  const [ref, setRef] = useState(todayStr())

  const data = useLiveQuery(async () => ({
    daily: (await db.dailyRecords.toArray()) as R[],
    adm: (await db.admissions.toArray()) as R[],
    labs: (await db.labs.toArray()) as R[],
    projects: (await db.projects.toArray()) as R[],
    clients: (await db.clients.toArray()) as R[],
    tx: (await db.transactions.toArray()) as R[],
    videos: (await db.videos.toArray()) as R[],
    skills: (await db.skills.toArray()) as R[],
    rate: Number((await db.settings.get('usdToBdt'))?.value) || 0,
  }), [])

  if (!data) return <p className="text-sm text-gray-400">লোড হচ্ছে...</p>

  const [from, to] = range(period, ref)
  const inR = (d?: string) => !!d && d >= from && d <= to
  const sum = (list: R[], k: string) => list.reduce((s, r) => s + (Number(r[k]) || 0), 0)

  // পড়াশোনা
  const daily = data.daily.filter((r) => inR(r.date))
  const actual = sum(daily, 'actualMinutes')
  const planned = sum(daily, 'plannedMinutes')
  const done = daily.reduce((s, r) => s + countLines(r.completedTasks ?? ''), 0)
  const notDone = daily.reduce((s, r) => s + countLines(r.uncompletedTasks ?? ''), 0)
  const days = new Set(daily.filter((r) => r.actualMinutes > 0).map((r) => r.date)).size
  const cyber = daily
    .filter((r) => ['Hands-on labs', 'Practice'].includes(r.method))
    .reduce((s, r) => s + (r.actualMinutes || 0), 0)
  const mistakes = daily.filter((r) => (r.mistakes ?? '').trim()).length

  const subj: Record<string, { a: number; p: number; d: number; n: number }> = {}
  daily.forEach((r) => {
    const s = (subj[r.subject] ??= { a: 0, p: 0, d: 0, n: 0 })
    s.a += r.actualMinutes || 0
    s.p += r.plannedMinutes || 0
    s.d += r.difficulty || 0
    s.n += 1
  })
  const subjectChart = Object.entries(subj)
    .map(([name, v]) => ({ name, hours: Number((v.a / 60).toFixed(1)) }))
    .sort((a, b) => b.hours - a.hours)
  const weak = Object.entries(subj).flatMap(([name, v]) => {
    const why: string[] = []
    if (v.p > 0 && v.a / v.p < 0.8) why.push(`পরিকল্পনার ${Math.round((v.a / v.p) * 100)}% পড়া হয়েছে`)
    if (v.n > 0 && v.d / v.n >= 4) why.push(`গড় কঠিনতা ${(v.d / v.n).toFixed(1)}/৫`)
    return why.length ? [`${name}: ${why.join(', ')}`] : []
  })

  // ট্রেন্ড
  const monthly = period === 'all' || period === 'year'
  const trendMap: Record<string, number> = {}
  daily.forEach((r) => {
    const k = monthly ? r.date.slice(0, 7) : r.date.slice(5)
    trendMap[k] = (trendMap[k] ?? 0) + (r.actualMinutes || 0)
  })
  const trend = Object.entries(trendMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, m]) => ({ key: k, hours: Number((m / 60).toFixed(1)) }))

  // মক টেস্ট, ল্যাব, প্রজেক্ট, স্কিল
  const mocks = data.adm.filter((e) => e.kind === 'মক টেস্ট' && inR(e.date) && e.total > 0)
  const mockAvg = mocks.length
    ? `${Math.round(mocks.reduce((s, e) => s + (e.score / e.total) * 100, 0) / mocks.length)}%`
    : 'ডেটা নেই'
  const labsDone = data.labs.filter((l) => l.status === 'Completed' && inR(l.completedDate)).length
  const projs = data.projects.filter((p) => inR(p.completionDate)).length
  const skillsPracticed = data.skills.filter((s) => inR(s.lastPracticed)).length
  const sk = summarizeSkills(data.skills.map((s) => normalizeSkill(s)))

  // ফ্রিল্যান্সিং (আয় নিচে Finance থেকে আসে, দুবার গোনা হয় না)
  const inquiries = data.clients.filter((c) => inR(c.inquiryDate)).length
  const delivered = data.clients.filter(
    (c) => ['Delivered', 'Paid'].includes(c.status) && inR(c.deliveryDate),
  ).length

  // অর্থ
  let rev = 0, exp = 0, sav = 0, skipped = 0
  data.tx.filter((t) => inR(t.date)).forEach((t) => {
    const v = t.currency === 'USD' ? t.amount : data.rate > 0 ? t.amount / data.rate : null
    if (v === null) return void skipped++
    if (t.type === 'Income') rev += v
    else if (t.type === 'Expense') exp += v
    else sav += v
  })
  const usd = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`

  // YouTube
  const vids = data.videos.filter((v) => inR(v.uploadDate))

  const sections: { title: string; items: [string, string][] }[] = [
    { title: 'পড়াশোনা', items: [
      ['মোট পড়া', fmtMinutes(actual)],
      ['পরিকল্পিত', fmtMinutes(planned)],
      ['সময় লক্ষ্য', planned ? `${Math.round((actual / planned) * 100)}%` : 'ডেটা নেই'],
      ['পড়ার দিন', String(days)],
      ['সম্পন্ন কাজ', `${done} (অসম্পন্ন ${notDone})`],
      ['সাইবার প্র্যাকটিস (Practice + Hands-on labs)', fmtMinutes(cyber)],
      ['ভুল লেখা হয়েছে এমন রেকর্ড', String(mistakes)],
    ] },
    { title: 'প্রস্তুতি ও স্কিল', items: [
      ['মক টেস্ট (সংখ্যা)', String(mocks.length)],
      ['মক টেস্ট গড় স্কোর', mockAvg],
      ['Completed ল্যাব/রুম', String(labsDone)],
      ['সম্পন্ন প্রজেক্ট', String(projs)],
      ['এই সময়ে অনুশীলন হয়েছে এমন স্কিল', String(skillsPracticed)],
    ] },
    { title: 'স্কিল ডেভেলপমেন্ট (বর্তমান অবস্থা, সময়কাল নির্বিশেষে)', items: sk.total === 0
      ? [['মোট স্কিল', '0'], ['অবস্থা', 'কোনো Skill যোগ করা হয়নি']]
      : [
        ['মোট স্কিল', String(sk.total)],
        ['Skills Learned (কিছু শেখার তথ্য আছে)', String(sk.learned)],
        ['In Progress', String(sk.inProgress)],
        ['Completed (আপনার দেওয়া অবস্থা)', String(sk.completed)],
        ['সংরক্ষিত মোট শেখার ঘণ্টা', String(Number(sk.hours.toFixed(2)))],
        ['সংরক্ষিত মোট সম্পন্ন লেসন', String(sk.lessons)],
        ...sk.categories.map((c): [string, string] => [
          `${c.name}: গড় অগ্রগতি`,
          c.avgPct === undefined
            ? `তথ্য নেই (${c.total}টি স্কিল)`
            : `${c.avgPct}% (${c.pctCount}/${c.total}টির তথ্য)`,
        ]),
      ] },
    { title: 'ফ্রিল্যান্সিং', items: [
      ['নতুন ইনকোয়ারি', String(inquiries)],
      ['ডেলিভারি/Paid প্রজেক্ট', String(delivered)],
    ] },
    { title: 'অর্থ (USD)', items: [
      ['Revenue', usd(rev)],
      ['Expenses', usd(exp)],
      ['Net Profit', usd(rev - exp)],
      ['Savings (আপনার লেখা)', usd(sav)],
      ...(skipped ? [['রূপান্তরহীন BDT এন্ট্রি', String(skipped)] as [string, string]] : []),
    ] },
    { title: 'YouTube', items: [
      ['ভিডিও আপলোড', String(vids.length)],
      ['ভিউ', String(sum(vids, 'views'))],
      ['নতুন সাবস্ক্রাইবার', String(sum(vids, 'subsGained'))],
      ['আয় (USD)', usd(sum(vids, 'revenueUsd'))],
    ] },
  ]

  function exportCsv() {
    const rows = sections.flatMap((s) =>
      s.items.map(([k, v]) => ({ section: s.title, item: k, value: v })))
    download(`report-${period}-${ref}.csv`, toCsv(rows), 'text/csv;charset=utf-8')
  }

  const rangeText = period === 'all' ? 'সব সময়' : from === to ? from : `${from} থেকে ${to}`
  const spanDays = period === 'all' ? null : differenceInCalendarDays(parseISO(to), parseISO(from)) + 1

  return (
    <div className="space-y-6">
      <div className="no-print">
        <h2 className="text-2xl font-bold text-neon">Reports</h2>
      </div>

      <div className="no-print flex flex-wrap items-end gap-3 rounded-lg border border-border bg-panel p-4">
        <label className="text-xs text-gray-400">রিপোর্টের ধরন
          <select className={`${input} mt-1 block`} value={period}
            onChange={(e) => setPeriod(e.target.value as Period)}>
            {(Object.keys(labels) as Period[]).map((p) => <option key={p} value={p}>{labels[p]}</option>)}
          </select>
        </label>
        {period !== 'all' && (
          <label className="text-xs text-gray-400">যেকোনো তারিখ (এই তারিখ যে সময়ে পড়ে)
            <input type="date" className={`${input} mt-1 block`} value={ref}
              onChange={(e) => setRef(e.target.value || todayStr())} />
          </label>
        )}
        <button onClick={() => window.print()}
          className="flex items-center gap-2 rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black">
          <Printer size={16} /> PDF / Print
        </button>
        <button onClick={exportCsv}
          className="flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm hover:border-neon">
          <Download size={16} /> CSV
        </button>
      </div>

      <div>
        <h3 className="text-lg font-bold">HACKER DADU BD · {labels[period]} রিপোর্ট</h3>
        <p className="text-sm text-gray-400">
          সময়: {rangeText}{spanDays ? ` (${spanDays} দিন)` : ''}
        </p>
      </div>

      {sections.map((s) => (
        <div key={s.title} className="rounded-lg border border-border bg-panel p-4">
          <h4 className="mb-2 font-semibold text-neon">{s.title}</h4>
          {s.items.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 border-t border-border py-1.5 text-sm first:border-0">
              <span className="text-gray-300">{k}</span>
              <span className="font-semibold">{v}</span>
            </div>
          ))}
        </div>
      ))}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-border bg-panel p-4">
          <p className="mb-3 text-sm font-semibold">বিষয়ভিত্তিক পড়া (ঘণ্টা)</p>
          {subjectChart.length === 0 ? (
            <p className="text-sm text-gray-500">এই সময়ে কোনো রেকর্ড নেই।</p>
          ) : (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={subjectChart}>
                  <XAxis dataKey="name" stroke="#AAB5C5" fontSize={11} />
                  <YAxis stroke="#AAB5C5" fontSize={11} />
                  <Tooltip contentStyle={{ background: '#222B3A', border: '1px solid #354155' }} />
                  <Bar dataKey="hours" name="ঘণ্টা" fill="#C69B70" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
        <div className="rounded-lg border border-border bg-panel p-4">
          <p className="mb-3 text-sm font-semibold">
            {monthly ? 'মাসভিত্তিক' : 'দিনভিত্তিক'} পড়া (ঘণ্টা)
          </p>
          {trend.length === 0 ? (
            <p className="text-sm text-gray-500">এই সময়ে কোনো রেকর্ড নেই।</p>
          ) : (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trend}>
                  <XAxis dataKey="key" stroke="#AAB5C5" fontSize={10} />
                  <YAxis stroke="#AAB5C5" fontSize={11} />
                  <Tooltip contentStyle={{ background: '#222B3A', border: '1px solid #354155' }} />
                  <Bar dataKey="hours" name="ঘণ্টা" fill="#C69B70" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-border bg-panel p-4">
        <h4 className="mb-2 font-semibold text-danger">দুর্বলতা বিশ্লেষণ</h4>
        {weak.length === 0 ? (
          <p className="text-sm text-gray-500">
            এই সময়ের ডেটায় স্পষ্ট দুর্বলতা পাওয়া যায়নি, অথবা ডেটা যথেষ্ট নয়।
          </p>
        ) : (
          <ul className="list-disc space-y-1 pl-5 text-sm text-gray-300">
            {weak.map((w) => <li key={w}>{w}</li>)}
          </ul>
        )}
        <p className="mt-2 text-xs text-gray-500">
          নিয়ম: পরিকল্পনার ৮০%-এর কম পড়া, অথবা গড় কঠিনতা ৪ বা তার বেশি হলে বিষয়টি এখানে আসে।
          এটি শুধু আপনার লেখা ডেটার সরল হিসাব।
        </p>
      </div>
    </div>
  )
}