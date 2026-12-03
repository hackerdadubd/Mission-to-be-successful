/* eslint-disable @typescript-eslint/no-explicit-any */
import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { todayStr } from '../../lib/dates'
import { normalizePlan, sortPlans } from '../../lib/planTypes'
import { Card, Section, Empty, Progress, Loading, daysLabel } from '../ui'

type R = Record<string, any>

export default function EducationSection() {
  const rows = useLiveQuery(() => db.educationPlans.toArray(), [])
  const active = useLiveQuery(() => db.settings.get('activePlanId'), [])
  const adm = useLiveQuery(() => db.admissions.toArray(), [])

  const plans = useMemo(
    () => (rows ?? []).map((r) => normalizePlan(r)).sort(sortPlans), [rows])

  if (!rows || !adm) return <Section title="Education & Admission Roadmap"><Loading /></Section>

  const today = todayStr()
  const activeId = typeof active?.value === 'number' ? active.value : undefined
  const list = adm as unknown as R[]
  const apps = list.filter((e) => e.kind !== 'মক টেস্ট')
  const done = apps.filter((e) => e.status === 'Done').length
  const pct = apps.length ? Math.round((done / apps.length) * 100) : 0
  const mocks = list.filter((e) => e.kind === 'মক টেস্ট' && e.total > 0)
    .sort((a, b) => b.date.localeCompare(a.date))
  const lastMock = mocks[0] ? `${Math.round((mocks[0].score / mocks[0].total) * 100)}%` : null

  // আসন্ন তারিখ: Admission Tracker-এর এন্ট্রি + প্ল্যানের নিজস্ব ডেডলাইন
  const upcoming = [
    ...apps.filter((e) => e.status === 'Pending' && e.date >= today)
      .map((e) => ({ id: `a${e.id}`, date: e.date as string, text: e.title as string })),
    ...plans.filter((p) => p.deadline && p.deadline >= today)
      .map((p) => ({ id: `p${p.id}`, date: p.deadline, text: `${p.name} (প্ল্যান ডেডলাইন)` })),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5)

  return (
    <Section title="Education & Admission Roadmap">
      {plans.length === 0 ? (
        <Card title="Education Plans">
          <Empty text="এখনো কোনো Education Plan যোগ করা হয়নি। CSV/Excel ফাইল Import করে শুরু করুন।" to="/education" />
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {plans.map((p) => {
            const on = activeId === p.id
            return (
              <div key={p.id} className={`rounded-lg border bg-panel p-4 ${on ? 'border-neon active-card' : 'border-border'}`}>
                <p className="text-xs text-gray-400">
                  {p.priority !== undefined ? `অগ্রাধিকার #${p.priority}` : p.plan ? `Plan ${p.plan}` : 'প্ল্যান'}
                  {on && <span className="text-neon"> · সক্রিয়</span>}
                </p>
                <p className="break-words font-bold">{p.name}</p>
                {p.institution && <p className="text-xs text-gray-400">{p.institution}</p>}
                {p.target && <p className="text-xs text-gray-500">{p.target}</p>}
                <p className="mt-2 text-sm">
                  অবস্থা: {p.status ? <span className="text-neon">{p.status}</span> : <span className="text-gray-500">দেওয়া নেই</span>}
                </p>
                {p.deadline && <p className="text-xs text-gray-400">ডেডলাইন: {p.deadline} · {daysLabel(p.deadline)}</p>}
              </div>
            )
          })}
        </div>
      )}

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
                <span className="min-w-0 truncate">{e.date} · {e.text}</span>
                <span className="shrink-0 text-neon">{daysLabel(e.date)}</span>
              </div>
            ))
          )}
        </Card>
      </div>
    </Section>
  )
}