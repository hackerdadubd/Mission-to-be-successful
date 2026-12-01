/* eslint-disable @typescript-eslint/no-explicit-any */
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { todayStr } from '../../lib/dates'
import { Card, Section, Empty, Progress, Loading, daysLabel } from '../ui'

type R = Record<string, any>

export function ProjectsSection() {
  const rows = useLiveQuery(() => db.projects.toArray(), [])
  if (!rows) return <Section title="Projects & Portfolio"><Loading /></Section>

  const p = rows as unknown as R[]
  const today = todayStr()
  const completed = p.filter((x) => x.completionDate && x.completionDate <= today).length
  const full = p.filter((x) => x.problem && x.solution && x.evidenceUrl).length
  const pct = p.length ? Math.round((full / p.length) * 100) : 0
  const recent = [...p].sort((a, b) => (b.completionDate || '').localeCompare(a.completionDate || '')).slice(0, 4)

  return (
    <Section title="Projects & Portfolio">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card title="মোট প্রজেক্ট"><p className="text-xl font-bold text-neon">{p.length}</p></Card>
        <Card title="Completed"><p className="text-xl font-bold text-neon">{completed}</p></Card>
        <Card title="Active"><p className="text-xl font-bold text-neon">{p.length - completed}</p></Card>
        <Card title="Portfolio সম্পূর্ণতা">
          <p className="text-xl font-bold text-neon">{pct}%</p>
          <Progress pct={pct} />
        </Card>
      </div>
      <Card title="সাম্প্রতিক প্রজেক্ট">
        {recent.length === 0 ? (
          <Empty text="কোনো প্রজেক্ট নেই।" to="/projects" />
        ) : (
          recent.map((x) => (
            <div key={x.id} className="flex justify-between gap-2 py-1 text-sm">
              <span className="min-w-0 truncate">{x.title}</span>
              <span className="shrink-0 text-xs text-gray-400">{x.completionDate || 'চলমান'}</span>
            </div>
          ))
        )}
      </Card>
      <p className="text-xs text-gray-500">
        Portfolio সম্পূর্ণ = সমস্যা, সমাধান ও প্রমাণ লিংক তিনটিই আছে এমন প্রজেক্ট ÷ মোট প্রজেক্ট।
      </p>
    </Section>
  )
}

export function DocumentsSection() {
  const rows = useLiveQuery(() => db.documents.toArray(), [])
  if (!rows) return <Section title="Scholarship & Documents"><Loading /></Section>

  const d = rows as unknown as R[]
  const today = todayStr()
  const isDone = (x: R) => ['Ready', 'Submitted', 'Received'].includes(x.status)
  const done = d.filter(isDone).length
  const pct = d.length ? Math.round((done / d.length) * 100) : 0
  const missing = d.filter((x) => !isDone(x))
  const upcoming = missing.filter((x) => x.deadline && x.deadline >= today)
    .sort((a, b) => a.deadline.localeCompare(b.deadline)).slice(0, 5)

  return (
    <Section title="Scholarship & Documents">
      <div className="grid gap-3 md:grid-cols-3">
        <Card title="ডকুমেন্ট প্রস্তুতি / স্কলারশিপ প্রস্তুতি">
          <p className="text-xl font-bold text-neon">{pct}%</p>
          <p className="text-xs text-gray-500">{done}/{d.length} Ready বা জমা</p>
          <Progress pct={pct} />
        </Card>
        <Card title={`অসম্পূর্ণ ডকুমেন্ট (${missing.length})`}>
          {d.length === 0 ? (
            <Empty text="কোনো ডকুমেন্ট যোগ করা হয়নি।" to="/documents" />
          ) : missing.length === 0 ? (
            <p className="text-sm text-neon">সবগুলো Ready বা জমা</p>
          ) : (
            missing.slice(0, 6).map((x) => (
              <p key={x.id} className="py-0.5 text-sm">{x.name} <span className="text-xs text-gray-500">· {x.status}</span></p>
            ))
          )}
        </Card>
        <Card title="আসন্ন ডকুমেন্ট ডেডলাইন">
          {upcoming.length === 0 ? (
            <Empty text="কোনো আসন্ন ডেডলাইন নেই।" to="/documents" />
          ) : (
            upcoming.map((x) => (
              <div key={x.id} className="flex justify-between gap-2 py-1 text-sm">
                <span className="min-w-0 truncate">{x.name}</span>
                <span className="shrink-0 text-neon">{daysLabel(x.deadline)}</span>
              </div>
            ))
          )}
        </Card>
      </div>
      <p className="text-xs text-gray-500">শুধু নাম, অবস্থা ও তারিখ দেখানো হয়। নম্বর বা নোট কখনো নয়।</p>
    </Section>
  )
}