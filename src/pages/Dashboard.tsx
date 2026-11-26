import type { ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { format, subDays, startOfMonth, differenceInCalendarDays, parseISO } from 'date-fns'
import { db } from '../db/db'
import { todayStr, fmtMinutes, calcStreak } from '../lib/dates'

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-panel p-4">
      <p className="text-xs text-gray-400">{title}</p>
      <div className="mt-1">{children}</div>
    </div>
  )
}

function Empty({ text, to }: { text: string; to?: string }) {
  return (
    <p className="text-sm text-gray-500">
      {text}{' '}
      {to && <Link to={to} className="text-neon underline">খুলুন</Link>}
    </p>
  )
}

export default function Dashboard() {
  const records = useLiveQuery(() => db.dailyRecords.toArray(), [])
  const plans = useLiveQuery(() => db.educationPlans.toArray(), [])
  const activeSetting = useLiveQuery(() => db.settings.get('activePlan'), [])
  const admissions = useLiveQuery(() => db.admissions.toArray(), [])

  const all = records ?? []
  const today = todayStr()
  const monthStart = format(startOfMonth(new Date()), 'yyyy-MM-dd')
  const sum = (list: typeof all) => list.reduce((s, r) => s + r.actualMinutes, 0)

  const todayMin = sum(all.filter((r) => r.date === today))
  const monthMin = sum(all.filter((r) => r.date >= monthStart))
  const streak = calcStreak(all.filter((r) => r.actualMinutes > 0).map((r) => r.date))

  const week = Array.from({ length: 7 }, (_, i) => {
    const d = subDays(new Date(), 6 - i)
    const key = format(d, 'yyyy-MM-dd')
    const mins = sum(all.filter((r) => r.date === key))
    return { day: format(d, 'EEE'), hours: Number((mins / 60).toFixed(2)), mins }
  })
  const weekMin = week.reduce((s, d) => s + d.mins, 0)

  // বর্তমান প্ল্যান
  const activeKey = (activeSetting?.value as string | undefined) ?? 'A'
  const activePlan = (plans ?? []).find(
    (p) => (p as { plan?: string }).plan === activeKey,
  ) as { name?: string; status?: string; target?: string } | undefined

  // পরবর্তী ডেডলাইন (মক টেস্ট বাদে, অসম্পন্ন, আজ বা ভবিষ্যতের)
  const next = ((admissions ?? []) as unknown as {
    id?: number; kind: string; title: string; date: string; status: string; plan: string
  }[])
    .filter((e) => e.kind !== 'মক টেস্ট' && e.status === 'Pending' && e.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))[0]
  const nextDays = next ? differenceInCalendarDays(parseISO(next.date), new Date()) : null

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-neon">Dashboard</h2>
        <p className="text-sm text-gray-400">{format(new Date(), 'EEEE, d MMMM yyyy')}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card title="আজকের পড়া">
          <p className="text-xl font-bold text-neon">{fmtMinutes(todayMin)}</p>
        </Card>
        <Card title="শেষ ৭ দিন">
          <p className="text-xl font-bold text-neon">{fmtMinutes(weekMin)}</p>
        </Card>
        <Card title="এই মাস">
          <p className="text-xl font-bold text-neon">{fmtMinutes(monthMin)}</p>
        </Card>
        <Card title="Streak">
          <p className="text-xl font-bold text-neon">{streak} দিন</p>
        </Card>
      </div>

      <div className="rounded-lg border border-border bg-panel p-4">
        <p className="mb-3 text-sm font-semibold">সাপ্তাহিক পড়ার অগ্রগতি (ঘণ্টা)</p>
        {all.length === 0 ? (
          <Empty text="এখনো কোনো রেকর্ড নেই।" to="/daily" />
        ) : (
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={week}>
                <XAxis dataKey="day" stroke="#8b98a9" fontSize={12} />
                <YAxis stroke="#8b98a9" fontSize={12} />
                <Tooltip
                  contentStyle={{ background: '#0b1220', border: '1px solid #16233a' }}
                  cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                />
                <Bar dataKey="hours" name="ঘণ্টা" fill="#39ff14" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <Card title="বর্তমান শিক্ষা পরিকল্পনা">
          {activePlan ? (
            <div className="text-sm">
              <p className="font-bold text-neon">Plan {activeKey}: {activePlan.name}</p>
              <p className="text-gray-400">অবস্থা: {activePlan.status}</p>
              {activePlan.target && <p className="text-gray-500">{activePlan.target}</p>}
            </div>
          ) : (
            <Empty text="Education Plans পেজটি একবার খুললে প্ল্যান তৈরি হবে।" to="/education" />
          )}
        </Card>

        <Card title="পরবর্তী গুরুত্বপূর্ণ ডেডলাইন">
          {next ? (
            <div className="text-sm">
              <p className="font-bold">{next.title}</p>
              <p className="text-gray-400">{next.date} · {next.plan}</p>
              <p className={nextDays !== null && nextDays <= 7 ? 'text-danger' : 'text-neon'}>
                {nextDays === 0 ? 'আজই' : `${nextDays} দিন বাকি`}
              </p>
            </div>
          ) : (
            <Empty text="কোনো আসন্ন তারিখ নেই।" to="/admission" />
          )}
        </Card>

        <Card title="মাসিক আয়">
          <Empty text="ধাপ ৭-এ যোগ হবে।" to="/finance" />
        </Card>
      </div>
    </div>
  )
}