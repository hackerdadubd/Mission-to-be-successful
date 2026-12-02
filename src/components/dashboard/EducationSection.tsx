/* eslint-disable @typescript-eslint/no-explicit-any */
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { todayStr } from '../../lib/dates'
import { Card, Section, Empty, Progress, Loading, daysLabel } from '../ui'

type R = Record<string, any>

const defs = [
  ['A', 'Khulna University (KU)', 'C Unit · Top 100 লক্ষ্য'],
  ['B', 'Dhaka Central University (DCU)', 'KU-তে কোনো সাবজেক্ট না পেলে'],
  ['C', 'China Full-Funded Scholarship', 'DCU-তে সুযোগ না পেলে'],
  ['D', 'Income & Skill Backup', 'বাকি সব না হলে'],
]

export default function EducationSection() {
  const plans = useLiveQuery(() => db.educationPlans.toArray(), [])
  const active = useLiveQuery(() => db.settings.get('activePlan'), [])
  const adm = useLiveQuery(() => db.admissions.toArray(), [])

  if (!plans || !adm) return <Section title="Education & Admission Roadmap"><Loading /></Section>

  const today = todayStr()
  const activeKey = (active?.value as string | undefined) ?? 'A'
  const saved = plans as unknown as R[]
  const list = adm as unknown as R[]
  const apps = list.filter((e) => e.kind !== 'মক টেস্ট')
  const done = apps.filter((e) => e.status === 'Done').length
  const pct = apps.length ? Math.round((done / apps.length) * 100) : 0
  const upcoming = apps
    .filter((e) => e.status === 'Pending' && e.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5)
  const mocks = list.filter((e) => e.kind === 'মক টেস্ট' && e.total > 0)
    .sort((a, b) => b.date.localeCompare(a.date))
  const lastMock = mocks[0] ? `${Math.round((mocks[0].score / mocks[0].total) * 100)}%` : null

  return (
    <Section title="Education & Admission Roadmap">
      <div className="grid gap-3 md:grid-cols-4">
        {defs.map(([k, name, cond]) => {
          const p = saved.find((x) => x.plan === k)
          const on = activeKey === k
          return (
            <div key={k} className={`rounded-lg border bg-panel p-4 ${on ? 'border-neon active-card' : 'border-border'}`}>
              <p className="text-xs text-gray-400">Plan {k}{on && <span className="text-neon"> · সক্রিয়</span>}</p>
              <p className="font-bold">{name}</p>
              <p className="text-xs text-gray-500">{cond}</p>
              <p className="mt-2 text-sm">অবস্থা: <span className="text-neon">{p?.status ?? 'ডেটা নেই'}</span></p>
            </div>
          )
        })}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <Card title="ভর্তি প্রস্তুতির অগ্রগতি (আবেদন/ডেডলাইন এন্ট্রি)">
          {apps.length === 0 ? (
            <Empty text="কোনো এন্ট্রি নেই। 0%" to="/admission" />
          ) : (
            <>
              <p className="text-sm"><span className="font-bold text-neon">{pct}%</span> ({done}/{apps.length} সম্পন্ন)</p>
              <Progress pct={pct} />
            </>
          )}
          <p className="mt-2 text-xs text-gray-500">
            মক টেস্ট: {mocks.length}টি{lastMock && ` · সর্বশেষ ${lastMock}`}
          </p>
        </Card>
        <Card title="আসন্ন ডেডলাইন">
          {upcoming.length === 0 ? (
            <Empty text="কোনো আসন্ন তারিখ নেই।" to="/admission" />
          ) : (
            upcoming.map((e) => (
              <div key={e.id} className="flex justify-between gap-2 py-1 text-sm">
                <span className="min-w-0 truncate">{e.date} · {e.title}</span>
                <span className="shrink-0 text-neon">{daysLabel(e.date)}</span>
              </div>
            ))
          )}
        </Card>
      </div>
    </Section>
  )
}