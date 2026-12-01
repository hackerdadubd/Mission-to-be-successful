/* eslint-disable @typescript-eslint/no-explicit-any */
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { Card, Section, Empty, Progress, Loading } from '../ui'

type R = Record<string, any>
const levels = ['Beginner', 'Elementary', 'Intermediate', 'Advanced', 'Professional']

const pctOf = (s: R) => {
  const c = levels.indexOf(s.currentLevel)
  const t = levels.indexOf(s.targetLevel)
  return c < 0 || t < 0 ? 0 : Math.min(100, Math.round(((c + 1) / (t + 1)) * 100))
}

const groups: [string, (s: R) => boolean][] = [
  ['Linux', (s) => s.name === 'Linux'],
  ['Networking', (s) => s.category === 'Networking'],
  ['Python', (s) => s.name === 'Python'],
  ['Web Security', (s) => s.category === 'Web Security'],
  ['WordPress Security', (s) => s.category === 'WordPress Security'],
]

export default function SkillsSection() {
  const skills = useLiveQuery(() => db.skills.toArray(), [])
  const labs = useLiveQuery(() => db.labs.toArray(), [])

  if (!skills || !labs) return <Section title="Cybersecurity Skills"><Loading /></Section>

  const sk = skills as unknown as R[]
  const lb = labs as unknown as R[]
  const hours = sk.reduce((s, k) => s + (Number(k.hours) || 0), 0)
  const lessons = sk.reduce((s, k) => s + (Number(k.lessons) || 0), 0)
  const current = sk.filter((k) => k.lastPracticed)
    .sort((a, b) => b.lastPracticed.localeCompare(a.lastPracticed))[0]
  const thm = lb.filter((l) => l.status === 'Completed' && /tryhackme/i.test(`${l.type} ${l.platform}`)).length
  const vbox = lb.filter((l) => l.status === 'Completed' && l.type === 'VirtualBox Lab').length
  const recent = [...lb]
    .sort((a, b) => (b.completedDate || b.startDate || '').localeCompare(a.completedDate || a.startDate || ''))
    .slice(0, 5)

  return (
    <Section title="Cybersecurity Skills">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card title="অনুশীলনের ঘণ্টা"><p className="text-xl font-bold text-neon">{hours}</p></Card>
        <Card title="সম্পন্ন লেসন"><p className="text-xl font-bold text-neon">{lessons}</p></Card>
        <Card title="TryHackMe Completed"><p className="text-xl font-bold text-neon">{thm}</p></Card>
        <Card title="VirtualBox ল্যাব Completed"><p className="text-xl font-bold text-neon">{vbox}</p></Card>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-3 rounded-lg border border-border bg-panel p-4">
          <p className="text-sm font-semibold">স্কিল অগ্রগতি (আপনার দেওয়া লেভেল অনুযায়ী)</p>
          {sk.length === 0 ? (
            <Empty text="Skill Development পেজটি একবার খুলুন।" to="/skills" />
          ) : (
            groups.map(([label, pick]) => {
              const g = sk.filter(pick)
              const rated = g.filter((s) => s.currentLevel).length
              const pct = g.length ? Math.round(g.reduce((s, k) => s + pctOf(k), 0) / g.length) : 0
              return (
                <div key={label}>
                  <div className="flex justify-between text-sm">
                    <span>{label}</span>
                    <span className="text-neon">{pct}% <span className="text-xs text-gray-500">(লেভেল দেওয়া {rated}/{g.length})</span></span>
                  </div>
                  <Progress pct={pct} />
                </div>
              )
            })
          )}
          <p className="text-xs text-gray-500">
            বর্তমান শেখার বিষয় (সর্বশেষ অনুশীলন): {current ? `${current.name} · ${current.lastPracticed}` : 'ডেটা নেই'}
          </p>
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