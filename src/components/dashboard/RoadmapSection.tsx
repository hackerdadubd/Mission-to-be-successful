import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { todayStr } from '../../lib/dates'
import { normKey } from '../../lib/textImport'
import { normalizeMilestone, mapById, catNameOf } from '../../lib/roadmap'
import { Card, Section, Empty, Progress, Loading, daysLabel } from '../ui'

interface Group { name: string; total: number; done: number }

export default function RoadmapSection() {
  const catRows = useLiveQuery(() => db.roadmapCategories.toArray(), [])
  const msRows = useLiveQuery(() => db.milestones.toArray(), [])

  const data = useMemo(() => {
    if (!catRows || !msRows) return null
    const byId = mapById(catRows)
    const ms = msRows.map((r) => normalizeMilestone(r))
    const groups = new Map<string, Group>()
    catRows.forEach((c) => groups.set(`c${c.id}`, { name: c.name, total: 0, done: 0 }))
    ms.forEach((m) => {
      const linked = m.categoryId !== undefined && byId.has(m.categoryId)
      const key = linked ? `c${m.categoryId}` : `a${normKey(m.area)}`
      const g = groups.get(key) ?? { name: m.area.trim() || 'ক্যাটাগরি নেই', total: 0, done: 0 }
      g.total++
      if (m.status === 'Done') g.done++
      groups.set(key, g)
    })
    return {
      byId, ms,
      groups: [...groups.values()].sort((a, b) => a.name.localeCompare(b.name)),
    }
  }, [catRows, msRows])

  if (!data) return <Section title="Business Roadmap"><Loading /></Section>

  const today = todayStr()
  const { ms, byId, groups } = data
  const completed = ms.filter((x) => x.status === 'Done').slice(-4).reverse()
  const upcoming = ms
    .filter((x) => x.status !== 'Done' && x.targetDate && x.targetDate >= today)
    .sort((a, b) => a.targetDate.localeCompare(b.targetDate))
    .slice(0, 5)

  if (groups.length === 0 && ms.length === 0) {
    return (
      <Section title="Business Roadmap">
        <Card title="ক্যাটাগরি ও মাইলস্টোন">
          <Empty text="এখনো কোনো ক্যাটাগরি বা মাইলস্টোন যোগ করা হয়নি। যোগ করুন বা ফাইল Import করুন।" to="/business" />
        </Card>
      </Section>
    )
  }

  return (
    <Section title="Business Roadmap">
      <div className="grid gap-3 md:grid-cols-2">
        {groups.map((g) => {
          const pct = g.total ? Math.round((g.done / g.total) * 100) : 0
          return (
            <Card key={g.name} title={g.name}>
              {g.total === 0 ? (
                <p className="text-sm text-gray-500">এই ক্যাটাগরিতে এখনো মাইলস্টোন নেই।</p>
              ) : (
                <>
                  <p className="text-sm">
                    <span className="text-xl font-bold text-neon">{pct}%</span> ({g.done}/{g.total} Done)
                  </p>
                  <Progress pct={pct} />
                </>
              )}
            </Card>
          )
        })}
      </div>
      <p className="text-xs text-gray-500">
        এগুলো আপনার নিজের দেওয়া ক্যাটাগরি ও লক্ষ্য। শতাংশ শুধু &quot;Done&quot; করা মাইলস্টোন গুনে হয়।
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <Card title="সম্পন্ন মাইলস্টোন">
          {completed.length === 0 ? <Empty text="এখনো কোনোটি Done নয়।" to="/business" /> :
            completed.map((x) => (
              <p key={x.id} className="py-0.5 text-sm">
                {x.title} <span className="text-xs text-gray-500">· {catNameOf(x, byId)}</span>
              </p>
            ))}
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