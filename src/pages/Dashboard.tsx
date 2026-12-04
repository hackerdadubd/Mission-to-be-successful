import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import {
  format, startOfWeek, startOfMonth, endOfMonth, eachDayOfInterval, addDays,
} from 'date-fns'
import { BookOpen, ListChecks, TrendingUp, TrendingDown, Terminal, Video } from 'lucide-react'
import { db } from '../db/db'
import { todayStr, fmtMinutes, countLines, calcStreak } from '../lib/dates'
import { isActiveOn } from '../lib/routineSync'
import { Card, Empty, Progress, Loading, tip } from '../components/ui'
import EducationSection from '../components/dashboard/EducationSection'
import SkillsSection from '../components/dashboard/SkillsSection'
import MoneySection from '../components/dashboard/MoneySection'
import YouTubeSection from '../components/dashboard/YouTubeSection'
import { ProjectsSection, DocumentsSection } from '../components/dashboard/PortfolioDocsSection'
import RoadmapSection from '../components/dashboard/RoadmapSection'
import GoalsSection from '../components/dashboard/GoalsSection'

const fmt = (d: Date) => format(d, 'yyyy-MM-dd')
const inputCls =
  'w-28 rounded-lg border border-border bg-bg px-3 py-1.5 text-sm outline-none focus:border-neon'

const quick = [
  { to: '/daily', label: 'স্টাডি সেশন', icon: BookOpen },
  { to: '/routine', label: 'টাস্ক', icon: ListChecks },
  { to: '/finance', label: 'আয়', icon: TrendingUp },
  { to: '/finance', label: 'খরচ', icon: TrendingDown },
  { to: '/labs', label: 'ল্যাব', icon: Terminal },
  { to: '/youtube', label: 'YouTube ভিডিও', icon: Video },
]

export default function Dashboard() {
  const now = new Date()
  const today = todayStr()
  const records = useLiveQuery(() => db.dailyRecords.toArray(), [])
  const routines = useLiveQuery(() => db.routines.toArray(), [])
  const milestones = useLiveQuery(() => db.milestones.toArray(), [])
  const goalRow = useLiveQuery(() => db.settings.get('dailyGoalMinutes'), [])
  const todayLinked = useLiveQuery(
    () => db.dailyRecords.where('date').equals(today).filter((r) => r.routineId !== undefined).toArray(),
    [today],
  )

  const [goalInput, setGoalInput] = useState('')
  useEffect(() => {
    if (goalRow) setGoalInput(String(Number(goalRow.value) / 60 || ''))
  }, [goalRow])

  if (!records || !routines || !milestones || !todayLinked) return <Loading />

  const all = records
  const sumMin = (list: typeof all) => list.reduce((s, r) => s + (r.actualMinutes || 0), 0)
  const minutesOn = (key: string) => sumMin(all.filter((r) => r.date === key))
  const plannedOn = (key: string) =>
    all.filter((r) => r.date === key).reduce((s, r) => s + (r.plannedMinutes || 0), 0)

  const todayMin = minutesOn(today)
  const wkStart = startOfWeek(now, { weekStartsOn: 6 })
  const wkDays = eachDayOfInterval({ start: wkStart, end: addDays(wkStart, 6) })
  const weekData = wkDays.map((d) => ({
    day: format(d, 'EEE'),
    Actual: Number((minutesOn(fmt(d)) / 60).toFixed(2)),
    Planned: Number((plannedOn(fmt(d)) / 60).toFixed(2)),
  }))
  const weekMin = wkDays.reduce((s, d) => s + minutesOn(fmt(d)), 0)

  const monthDays = eachDayOfInterval({ start: startOfMonth(now), end: endOfMonth(now) })
  const monthData = monthDays.map((d) => ({
    day: format(d, 'd'),
    hours: Number((minutesOn(fmt(d)) / 60).toFixed(2)),
  }))
  const monthMin = monthDays.reduce((s, d) => s + minutesOn(fmt(d)), 0)
  const totalMin = sumMin(all)
  const streak = calcStreak(all.filter((r) => r.actualMinutes > 0).map((r) => r.date))

  const goalMin = Number(goalRow?.value) || 0
  const goalPct = goalMin > 0 ? Math.round((todayMin / goalMin) * 100) : null

  async function saveGoal() {
    const h = Number(goalInput)
    if (!(h > 0)) return
    await db.settings.put({ key: 'dailyGoalMinutes', value: Math.round(h * 60) })
  }

  // রুটিন: আজকের তারিখে সংযুক্ত রেকর্ড আছে কি না
  const doneIds = new Set(todayLinked.map((r) => r.routineId))
  const activeToday = routines.filter(
    (r) => isActiveOn(r, today).active || (r.id !== undefined && doneIds.has(r.id)))
  const rDone = activeToday.filter((r) => r.id !== undefined && doneIds.has(r.id)).length

  const todayRecs = all.filter((r) => r.date === today)
  const tasksDone = todayRecs.reduce((s, r) => s + countLines(r.completedTasks), 0)
  const tasksLeft = todayRecs.reduce((s, r) => s + countLines(r.uncompletedTasks), 0)

  const ms = milestones as unknown as { status?: string }[]
  const msDone = ms.filter((m) => m.status === 'Done').length
  const roadPct = ms.length ? Math.round((msDone / ms.length) * 100) : 0

  return (
    <div className="space-y-8">
      <div className="rounded-lg border border-border bg-panel p-5">
        <p className="text-xs tracking-widest text-gray-400">LEARN. PRACTICE. EARN. BUILD.</p>
        <h2 className="mt-1 text-2xl font-bold text-neon">Welcome back, Hacker Dadu!</h2>
        <p className="text-sm text-gray-400">{format(now, 'EEEE, d MMMM yyyy')}</p>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <p className="text-xs text-gray-400">আজকের অগ্রগতি</p>
            <p className="text-sm">
              পড়া <span className="font-bold text-neon">{fmtMinutes(todayMin)}</span>
              {' · '}রুটিন <span className="font-bold text-neon">{rDone}/{activeToday.length}</span>
              {' · '}সম্পন্ন কাজ <span className="font-bold text-neon">{tasksDone}</span>
              {tasksLeft > 0 && <span className="text-gray-500"> (বাকি {tasksLeft})</span>}
            </p>
            {goalPct !== null && <Progress pct={goalPct} />}
          </div>
          <div>
            <p className="text-xs text-gray-400">Roadmap অগ্রগতি (Business Roadmap)</p>
            {ms.length === 0 ? (
              <Empty text="কোনো মাইলস্টোন নেই। 0%" to="/business" />
            ) : (
              <>
                <p className="text-sm"><span className="font-bold text-neon">{roadPct}%</span> ({msDone}/{ms.length} Done)</p>
                <Progress pct={roadPct} />
              </>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {quick.map(({ to, label, icon: Icon }) => (
            <Link key={label} to={to}
              className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm hover:border-neon hover:text-neon">
              <Icon size={16} /> {label}
            </Link>
          ))}
        </div>
      </div>

      <section className="space-y-3">
        <h3 className="font-semibold text-neon">Education & Study Analytics</h3>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Card title="আজ"><p className="text-xl font-bold text-neon">{fmtMinutes(todayMin)}</p></Card>
          <Card title="এই সপ্তাহ"><p className="text-xl font-bold text-neon">{fmtMinutes(weekMin)}</p></Card>
          <Card title="এই মাস"><p className="text-xl font-bold text-neon">{fmtMinutes(monthMin)}</p></Card>
          <Card title="মোট"><p className="text-xl font-bold text-neon">{fmtMinutes(totalMin)}</p></Card>
          <Card title="Streak"><p className="text-xl font-bold text-neon">{streak} দিন</p></Card>
        </div>

        <div className="rounded-lg border border-border bg-panel p-4">
          <p className="text-sm font-semibold">দৈনিক স্টাডি লক্ষ্য</p>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-2 text-gray-400">
              প্রতিদিন (ঘণ্টা)
              <input type="number" min={0.5} step={0.5} className={inputCls}
                value={goalInput} onChange={(e) => setGoalInput(e.target.value)} />
            </label>
            <button onClick={saveGoal}
              className="rounded-lg bg-neon px-3 py-1.5 text-sm font-semibold text-black">সংরক্ষণ</button>
            {goalPct === null ? (
              <span className="text-gray-500">লক্ষ্য দিলে আজকের পূরণের হার দেখাবে।</span>
            ) : (
              <span>আজ: <span className="font-bold text-neon">{goalPct}%</span> ({fmtMinutes(todayMin)} / {fmtMinutes(goalMin)})</span>
            )}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-border bg-panel p-4">
            <p className="mb-3 text-sm font-semibold">এই সপ্তাহ: পরিকল্পিত বনাম প্রকৃত (ঘণ্টা)</p>
            {all.length === 0 ? <Empty text="এখনো কোনো রেকর্ড নেই।" to="/daily" /> : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weekData}>
                    <XAxis dataKey="day" stroke="#AAB5C5" fontSize={12} />
                    <YAxis stroke="#AAB5C5" fontSize={12} />
                    <Tooltip contentStyle={tip} cursor={{ fill: 'rgba(255,255,255,0.05)' }} />
                    <Legend />
                    <Bar dataKey="Planned" fill="#354155" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Actual" fill="#C69B70" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
          <div className="rounded-lg border border-border bg-panel p-4">
            <p className="mb-3 text-sm font-semibold">{format(now, 'MMMM')}: মাসিক ট্রেন্ড (ঘণ্টা)</p>
            {all.length === 0 ? <Empty text="এখনো কোনো রেকর্ড নেই।" to="/daily" /> : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthData}>
                    <XAxis dataKey="day" stroke="#AAB5C5" fontSize={10} />
                    <YAxis stroke="#AAB5C5" fontSize={12} />
                    <Tooltip contentStyle={tip} cursor={{ fill: 'rgba(255,255,255,0.05)' }} />
                    <Bar dataKey="hours" name="ঘণ্টা" fill="#C69B70" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      </section>

      <EducationSection />
      <SkillsSection />
      <MoneySection />
      <YouTubeSection />
      <ProjectsSection />
      <DocumentsSection />
      <RoadmapSection />
      <GoalsSection />
    </div>
  )
}