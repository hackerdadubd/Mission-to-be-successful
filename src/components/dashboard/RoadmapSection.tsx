/* eslint-disable @typescript-eslint/no-explicit-any */
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { todayStr } from '../../lib/dates'
import { Card, Section, Empty, Progress, Loading, daysLabel } from '../ui'

type R = Record<string, any>

export default function RoadmapSection() {
  const rows = useLiveQuery(() => db.milestones.toArray(), [])
  if (!rows) return <Section title="Business Roadmap"><Loading /></Section>

  const m = rows as unknown as R[]
  const today = todayStr()
  const part = (prefix: string) => {
    const g = m.filter((x) => String(x.area).startsWith(prefix))
    const done = g.filter((x) => x.status === 'Done').length
    return { total: g.length, done, pct: g.length ? Math.round((done / g.length) * 100) : 0 }
  }
  const agency = part('Agency')
  const school = part('School')
  const online = m.filter((x) => x.area === 'School: Online platform').length
  const campus = m.filter((x) => x.area === 'School: Physical campus').length
  const completed = m.filter((x) => x.status === 'Done').slice(-4).reverse()
  const upcoming = m.filter((x) => x.status !== 'Done' && x.targetDate && x.targetDate >= today)
    .sort((a, b) => a.targetDate.localeCompare(b.targetDate)).slice(0, 5)

  const bar = (label: string, g: typeof agency) => (
    <Card title={label}>
      <p className="text-sm"><span className="text-xl font-bold text-neon">{g.pct}%</span> ({g.done}/{g.total} Done)</p>
      <Progress pct={g.pct} />
    </Card>
  )

  return (
    <Section title="Business Roadmap">
      <div className="grid gap-3 md:grid-cols-2">
        {bar('International Cybersecurity Agency', agency)}
        {bar('Hybrid International Cybersecurity School', school)}
      </div>
      <p className="text-xs text-gray-500">
        School মাইলস্টোন: অনলাইন প্ল্যাটফর্ম {online}টি · ফিজিক্যাল ক্যাম্পাস {campus}টি। এগুলো আপনার দীর্ঘমেয়াদি লক্ষ্য, এখনো থাকা ব্যবসা নয়।
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <Card title="সম্পন্ন মাইলস্টোন">
          {completed.length === 0 ? <Empty text="এখনো কোনোটি Done নয়।" to="/business" /> :
            completed.map((x) => <p key={x.id} className="py-0.5 text-sm">{x.title}</p>)}
        </Card>
        <Card title="আসন্ন মাইলস্টোন">
          {upcoming.length === 0 ? <Empty text="তারিখসহ কোনো আসন্ন মাইলস্টোন নেই।" to="/business" /> :
            upcoming.map((x) => (
              <div key={x.id} className="flex justify-between gap-2 py-1 text-sm">
                <span className="min-w-0 truncate">{x.title}</span>
                <span className="shrink-0 text-neon">{daysLabel(x.targetDate)}</span>
              </div>
            ))}
        </Card>
      </div>
    </Section>
  )
}