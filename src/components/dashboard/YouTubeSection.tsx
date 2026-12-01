/* eslint-disable @typescript-eslint/no-explicit-any */
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { todayStr } from '../../lib/dates'
import { Card, Section, Empty, Loading, daysLabel } from '../ui'

type R = Record<string, any>

export default function YouTubeSection() {
  const rows = useLiveQuery(() => db.videos.toArray(), [])
  if (!rows) return <Section title="YouTube Analytics · Hacker Dadu BD"><Loading /></Section>

  const v = rows as unknown as R[]
  const today = todayStr()
  const sum = (k: string) => v.reduce((s, x) => s + (Number(x[k]) || 0), 0)
  const published = v.filter((x) => x.videoType !== 'Idea only' && x.uploadDate && x.uploadDate <= today)
  const planned = v.length - published.length
  const scheduled = v.filter((x) => x.uploadDate && x.uploadDate > today)
    .sort((a, b) => a.uploadDate.localeCompare(b.uploadDate)).slice(0, 5)
  const inPipeline = v.filter((x) => !published.includes(x))
  const ready = (k: string) => inPipeline.filter((x) => x[k] === 'Done').length

  const stat = (label: string, val: string | number) => (
    <Card title={label}><p className="text-xl font-bold text-neon">{val}</p></Card>
  )

  return (
    <Section title="YouTube Analytics · Hacker Dadu BD">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stat('Long-form ভিডিও', v.filter((x) => x.videoType === 'Long-form').length)}
        {stat('Shorts', v.filter((x) => x.videoType === 'Short').length)}
        {stat('Published', published.length)}
        {stat('Planned (প্রকাশিত নয়)', planned)}
        {stat('নতুন সাবস্ক্রাইবার (ভিডিও থেকে)', sum('subsGained'))}
        {stat('মোট ভিউ', sum('views'))}
        {stat('ওয়াচ আওয়ার', sum('watchHours'))}
        {stat('ভিডিও আয় (USD)', `$${sum('revenueUsd')}`)}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Card title="Content calendar: আসন্ন আপলোড">
          {scheduled.length === 0 ? (
            <Empty text="ভবিষ্যতের তারিখসহ কোনো ভিডিও নেই।" to="/youtube" />
          ) : (
            scheduled.map((x) => (
              <div key={x.id} className="flex justify-between gap-2 py-1 text-sm">
                <span className="min-w-0 truncate">{x.uploadDate} · {x.title}</span>
                <span className="shrink-0 text-neon">{daysLabel(x.uploadDate)}</span>
              </div>
            ))
          )}
        </Card>
        <Card title="Production pipeline (অপ্রকাশিত ভিডিও)">
          <p className="text-sm">স্ক্রিপ্ট Done: <b className="text-neon">{ready('scriptStatus')}</b>/{inPipeline.length}</p>
          <p className="text-sm">থাম্বনেইল Done: <b className="text-neon">{ready('thumbnailStatus')}</b>/{inPipeline.length}</p>
          <p className="text-sm">এডিটিং Done: <b className="text-neon">{ready('editingStatus')}</b>/{inPipeline.length}</p>
        </Card>
      </div>
      <p className="text-xs text-gray-500">সব সংখ্যা আপনার সংরক্ষিত ডেটা থেকে। অ্যাপ YouTube থেকে কিছু আনে না।</p>
    </Section>
  )
}