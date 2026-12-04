/* eslint-disable @typescript-eslint/no-explicit-any */
import { useLiveQuery } from 'dexie-react-hooks'
import {
  format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, getDaysInMonth,
} from 'date-fns'
import { db } from '../../db/db'
import { todayStr, fmtMinutes, countLines } from '../../lib/dates'
import { isActiveOn } from '../../lib/routineSync'
import { Card, Section, Empty, Progress, Loading, daysLabel } from '../ui'

type R = Record<string, any>
const f = (d: Date) => format(d, 'yyyy-MM-dd')

export default function GoalsSection() {
  const d = useLiveQuery(async () => ({
    daily: (await db.dailyRecords.toArray()) as R[],
    routines: await db.routines.toArray(),
    adm: (await db.admissions.toArray()) as R[],
    docs: (await db.documents.toArray()) as R[],
    ms: (await db.milestones.toArray()) as R[],
    labs: (await db.labs.toArray()) as R[],
    clients: (await db.clients.toArray()) as R[],
    tx: (await db.transactions.toArray()) as R[],
    videos: (await db.videos.toArray()) as R[],
    projects: (await db.projects.toArray()) as R[],
    goal: Number((await db.settings.get('dailyGoalMinutes'))?.value) || 0,
    target: Number((await db.settings.get('monthlyTargetUsd'))?.value) || 0,
    rate: Number((await db.settings.get('usdToBdt'))?.value) || 0,
  }), [])

  if (!d) return <Section title="Reports & Goals"><Loading /></Section>

  const now = new Date()
  const today = todayStr()
  const mins = (a: string, b: string) =>
    d.daily.filter((r) => r.date >= a && r.date <= b).reduce((s, r) => s + (r.actualMinutes || 0), 0)
  const periods = [
    ['আজ', mins(today, today), d.goal],
    ['এই সপ্তাহ', mins(f(startOfWeek(now, { weekStartsOn: 6 })), f(endOfWeek(now, { weekStartsOn: 6 }))), d.goal * 7],
    ['এই মাস', mins(f(startOfMonth(now)), f(endOfMonth(now))), d.goal * getDaysInMonth(now)],
  ] as [string, number, number][]

  const msDone = d.ms.filter((m) => m.status === 'Done').length
  const roadPct = d.ms.length ? Math.round((msDone / d.ms.length) * 100) : 0

  const mKey = format(now, 'yyyy-MM')
  const revMonth = d.tx.filter((t) => t.type === 'Income' && t.date.startsWith(mKey))
    .reduce((s, t) => s + (t.currency === 'USD' ? t.amount : d.rate > 0 ? t.amount / d.rate : 0), 0)
  const incomePct = d.target > 0 ? Math.round((revMonth / d.target) * 100) : null

  const apps = d.adm.filter((e) => e.kind !== 'মক টেস্ট' && e.status === 'Pending' && e.date >= today)
  const upcoming = [
    ...apps.map((e) => ({ date: e.date, text: e.title })),
    ...d.docs.filter((x) => x.deadline && x.deadline >= today && !['Submitted', 'Received'].includes(x.status))
      .map((x) => ({ date: x.deadline, text: `ডকুমেন্ট: ${x.name}` })),
    ...d.ms.filter((x) => x.status !== 'Done' && x.targetDate && x.targetDate >= today)
      .map((x) => ({ date: x.targetDate, text: `মাইলস্টোন: ${x.title}` })),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6)

  const recent = [
    ...d.daily.map((r) => ({ date: r.date, text: `পড়া: ${r.subject} (${fmtMinutes(r.actualMinutes || 0)})` })),
    ...d.labs.filter((l) => l.completedDate).map((l) => ({ date: l.completedDate, text: `ল্যাব: ${l.name}` })),
    ...d.clients.filter((c) => c.inquiryDate).map((c) => ({ date: c.inquiryDate, text: `ক্লায়েন্ট: ${c.service}` })),
    ...d.tx.map((t) => ({ date: t.date, text: `${t.type}: ${t.category}` })),
    ...d.videos.filter((v) => v.uploadDate).map((v) => ({ date: v.uploadDate, text: `ভিডিও: ${v.title}` })),
    ...d.projects.filter((p) => p.completionDate).map((p) => ({ date: p.completionDate, text: `প্রজেক্ট: ${p.title}` })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8)

  // রুটিন: আজকের তারিখে সংযুক্ত Daily Tracker রেকর্ড থেকে (পুরনো done ফিল্ড নয়)
  const doneIds = new Set(
    d.daily.filter((r) => r.date === today && r.routineId !== undefined).map((r) => r.routineId))
  const activeToday = d.routines.filter(
    (r) => isActiveOn(r, today).active || (r.id !== undefined && doneIds.has(r.id)))
  const rDone = activeToday.filter((r) => r.id !== undefined && doneIds.has(r.id)).length
  const pending = activeToday.filter((r) => !(r.id !== undefined && doneIds.has(r.id)))
  const todayRecs = d.daily.filter((r) => r.date === today)
  const linesDone = todayRecs.reduce((s, r) => s + countLines(r.completedTasks ?? ''), 0)
  const linesLeft = todayRecs.reduce((s, r) => s + countLines(r.uncompletedTasks ?? ''), 0)

  return (
    <Section title="Reports & Goals">
      <div className="grid gap-3 md:grid-cols-3">
        {periods.map(([label, m, g]) => {
          const pct = g > 0 ? Math.round((m / g) * 100) : null
          return (
            <Card key={label} title={`${label}: পড়ার অগ্রগতি`}>
              <p className="text-sm">
                <span className="text-xl font-bold text-neon">{fmtMinutes(m)}</span>
                {pct !== null && <span className="text-gray-400"> / {fmtMinutes(g)} · {pct}%</span>}
              </p>
              {pct !== null ? <Progress pct={pct} /> : <p className="text-xs text-gray-500">দৈনিক লক্ষ্য দিলে শতাংশ দেখাবে।</p>}
            </Card>
          )
        })}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <Card title="Overall Roadmap সম্পূর্ণতা (Business Roadmap)">
          <p className="text-xl font-bold text-neon">{roadPct}%</p>
          <Progress pct={roadPct} />
        </Card>
        <Card title="মাসিক আয়ের লক্ষ্য পূরণ (আয়, পড়ার লক্ষ্য থেকে আলাদা)">
          {incomePct === null ? (
            <Empty text="লক্ষ্য দেওয়া নেই।" to="/finance" />
          ) : (
            <>
              <p className="text-xl font-bold text-neon">{incomePct}%</p>
              <Progress pct={incomePct} />
            </>
          )}
        </Card>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <Card title="Completed ও Pending কাজ">
          <p className="text-sm">রুটিন সম্পন্ন: <b className="text-neon">{rDone}</b> · বাকি: <b>{pending.length}</b></p>
          <p className="text-sm">আজকের লগে সম্পন্ন: <b className="text-neon">{linesDone}</b> · অসম্পন্ন: <b>{linesLeft}</b></p>
          {pending.slice(0, 4).map((r) => (
            <p key={r.id} className="text-xs text-gray-400">• {r.startTime ? `${r.startTime} ` : ''}{r.name}</p>
          ))}
        </Card>
        <Card title="আসন্ন কাজ ও ডেডলাইন">
          {upcoming.length === 0 ? <Empty text="কিছু নেই।" /> : upcoming.map((u, i) => (
            <div key={i} className="flex justify-between gap-2 py-0.5 text-sm">
              <span className="min-w-0 truncate">{u.text}</span>
              <span className="shrink-0 text-xs text-neon">{daysLabel(u.date)}</span>
            </div>
          ))}
        </Card>
        <Card title="সাম্প্রতিক কার্যক্রম">
          {recent.length === 0 ? <Empty text="কোনো কার্যক্রম নেই।" /> : recent.map((r, i) => (
            <p key={i} className="truncate py-0.5 text-sm">
              <span className="text-xs text-gray-500">{r.date}</span> {r.text}
            </p>
          ))}
        </Card>
      </div>
    </Section>
  )
}