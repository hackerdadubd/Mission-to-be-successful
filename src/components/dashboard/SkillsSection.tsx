/* eslint-disable @typescript-eslint/no-explicit-any */
import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { normalizeSkill, summarizeSkills } from '../../lib/skills'
import { Card, Section, Empty, Progress, Loading } from '../ui'

type R = Record<string, any>

export default function SkillsSection() {
  const skillRows = useLiveQuery(() => db.skills.toArray(), [])
  const labs = useLiveQuery(() => db.labs.toArray(), [])

  const skills = useMemo(() => (skillRows ?? []).map((r) => normalizeSkill(r)), [skillRows])
  const sum = useMemo(() => summarizeSkills(skills), [skills])

  if (!skillRows || !labs) return <Section title="Cybersecurity Skills"><Loading /></Section>

  const lb = labs as unknown as R[]
  const current = skills.filter((k) => k.lastPracticed)
    .sort((a, b) => b.lastPracticed.localeCompare(a.lastPracticed))[0]
  const thm = lb.filter((l) => l.status === 'Completed' && /tryhackme/i.test(`${l.type} ${l.platform}`)).length
  const vbox = lb.filter((l) => l.status === 'Completed' && l.type === 'VirtualBox Lab').length
  const recent = [...lb]
    .sort((a, b) => (b.completedDate || b.startDate || '').localeCompare(a.completedDate || a.startDate || ''))
    .slice(0, 5)

  const stat = (label: string, v: number | string) => (
    <Card title={label}><p className="text-xl font-bold text-neon">{v}</p></Card>
  )

  return (
    <Section title="Cybersecurity Skills">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stat('মোট স্কিল', sum.total)}
        {stat('Skills Learned', sum.learned)}
        {stat('In Progress', sum.inProgress)}
        {stat('Completed', sum.completed)}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stat('অনুশীলনের ঘণ্টা', sum.hours)}
        {stat('সম্পন্ন লেসন', sum.lessons)}
        {stat('TryHackMe Completed', thm)}
        {stat('VirtualBox ল্যাব Completed', vbox)}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-3 rounded-lg border border-border bg-panel p-4">
          <p className="text-sm font-semibold">ক্যাটাগরি অনুযায়ী অগ্রগতি</p>
          {sum.total === 0 ? (
            <Empty text="এখনো কোনো Skill যোগ করা হয়নি। CSV, Excel অথবা Text File Import করে শুরু করুন।" to="/skills" />
          ) : (
            sum.categories.map((c) => (
              <div key={c.name}>
                <div className="flex justify-between gap-2 text-sm">
                  <span className="min-w-0 truncate">{c.name}</span>
                  <span className="shrink-0 text-neon">
                    {c.avgPct !== undefined ? `${c.avgPct}%` : 'তথ্য নেই'}
                    <span className="text-xs text-gray-500"> ({c.total}টি স্কিল · Completed {c.completed} · In Progress {c.inProgress})</span>
                  </span>
                </div>
                {c.avgPct !== undefined && <Progress pct={c.avgPct} />}
              </div>
            ))
          )}
          {sum.total > 0 && (
            <p className="text-xs text-gray-500">
              গড় শুধু যে স্কিলে অগ্রগতি % বা লেভেল দেওয়া আছে সেগুলোর। বর্তমান শেখার বিষয় (সর্বশেষ অনুশীলন):{' '}
              {current ? `${current.name} · ${current.lastPracticed}` : 'ডেটা নেই'}
            </p>
          )}
        </div>

        <Card title="সাম্প্রতিক ল্যাব কার্যক্রম">
          {recent.length === 0 ? (
            <Empty text="কোনো ল্যাব এন্ট্রি নেই।" to="/labs" />
          ) : (
            recent.map((l) => (
              <div key={l.id} className="flex justify-between gap-2 py-1 text-sm">
                <span className="min-w-0 truncate">{l.name}</span>
                <span className="shrink-0 text-xs text-gray-400">{l.status} · {l.completedDate || l.startDate || '—'}</span>
              </div>
            ))
          )}
        </Card>
      </div>
    </Section>
  )
}