import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Trash2, CheckCircle2 } from 'lucide-react'
import { db } from '../db/db'

type MarkRow = { section: string; subject: string; marks: number }
type Plan = {
  id?: number
  plan: 'A' | 'B' | 'C' | 'D'
  name: string
  condition: string
  target: string
  preferred: string
  status: string
  notes: string
  marks: MarkRow[]
}

const statuses = [
  'শুরু হয়নি', 'প্রস্তুতি চলছে', 'আবেদন করা হয়েছে',
  'ফলাফলের অপেক্ষা', 'ভর্তি নিশ্চিত', 'সুযোগ পাইনি',
]

const seed: Plan[] = [
  {
    plan: 'A', name: 'Khulna University (KU)', condition: 'প্রথম পছন্দ',
    target: 'C Unit, লক্ষ্য: Top 100', preferred: 'Law',
    status: 'প্রস্তুতি চলছে', notes: '',
    marks: [
      { section: 'MCQ', subject: 'English', marks: 25 },
      { section: 'MCQ', subject: 'Bangla', marks: 20 },
      { section: 'MCQ', subject: 'General Knowledge', marks: 15 },
      { section: 'Written', subject: 'English', marks: 30 },
      { section: 'Written', subject: 'Bangla', marks: 10 },
    ],
  },
  {
    plan: 'B', name: 'Dhaka Central University (DCU)',
    condition: 'KU-তে কোনো সাবজেক্ট না পেলে',
    target: 'Science Unit', preferred: '',
    status: 'শুরু হয়নি', notes: '',
    marks: [
      { section: '', subject: 'Physics', marks: 0 },
      { section: '', subject: 'Chemistry', marks: 0 },
      { section: '', subject: 'Mathematics', marks: 0 },
      { section: '', subject: 'Biology', marks: 0 },
    ],
  },
  {
    plan: 'C', name: 'China Full-Funded Scholarship',
    condition: 'DCU-তে সুযোগ না পেলে',
    target: 'Intake: September 2027',
    preferred: 'Information Security / Cybersecurity / Chinese Language Program',
    status: 'শুরু হয়নি', notes: '', marks: [],
  },
  {
    plan: 'D', name: 'Income-Only Backup',
    condition: 'KU, DCU ও চীন কোনোটিতে না হলে',
    target: 'Full-time freelancing, WordPress Security, agency building',
    preferred: '', status: 'শুরু হয়নি', notes: '', marks: [],
  },
]

const input =
  'w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-neon'

function PlanCard({
  plan, active, onActivate,
}: { plan: Plan; active: boolean; onActivate: () => void }) {
  const [d, setD] = useState<Plan>(plan)
  const [msg, setMsg] = useState('')

  const total = d.marks.reduce((s, r) => s + (Number(r.marks) || 0), 0)

  const setRow = (i: number, patch: Partial<MarkRow>) =>
    setD({ ...d, marks: d.marks.map((r, j) => (j === i ? { ...r, ...patch } : r)) })

  async function save() {
    await db.educationPlans.put(d)
    setMsg('সংরক্ষিত হয়েছে')
    setTimeout(() => setMsg(''), 2000)
  }

  return (
    <div className={`space-y-3 rounded-lg border bg-panel p-4 ${
      active ? 'border-neon' : 'border-border'}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs text-gray-400">Plan {d.plan} · {d.condition}</p>
          <h3 className="text-lg font-bold">{d.name}</h3>
        </div>
        {active ? (
          <span className="flex items-center gap-1 text-sm text-neon">
            <CheckCircle2 size={16} /> সক্রিয়
          </span>
        ) : (
          <button onClick={onActivate}
            className="rounded-lg border border-border px-3 py-1 text-sm hover:border-neon">
            সক্রিয় করুন
          </button>
        )}
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <label className="text-xs text-gray-400">অবস্থা
          <select className={input} value={d.status}
            onChange={(e) => setD({ ...d, status: e.target.value })}>
            {statuses.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label className="text-xs text-gray-400">লক্ষ্য / ইউনিট
          <input className={input} value={d.target}
            onChange={(e) => setD({ ...d, target: e.target.value })} />
        </label>
        <label className="text-xs text-gray-400">পছন্দের বিষয়
          <input className={input} value={d.preferred}
            onChange={(e) => setD({ ...d, preferred: e.target.value })} />
        </label>
      </div>

      {(d.plan === 'A' || d.plan === 'B') && (
        <div className="space-y-2">
          <p className="text-xs text-gray-400">
            {d.plan === 'A'
              ? 'নম্বর কাঠামো (আপনার দেওয়া তথ্য, অফিসিয়াল সার্কুলার দেখে মিলিয়ে নিন)'
              : 'বিষয় ও নম্বর (সার্কুলার দেখে বসান)'}
          </p>
          {d.marks.map((r, i) => (
            <div key={i} className="grid grid-cols-[1fr_1.5fr_5rem_auto] gap-2">
              <input className={input} placeholder="অংশ" value={r.section}
                onChange={(e) => setRow(i, { section: e.target.value })} />
              <input className={input} placeholder="বিষয়" value={r.subject}
                onChange={(e) => setRow(i, { subject: e.target.value })} />
              <input type="number" min={0} className={input} value={r.marks}
                onChange={(e) => setRow(i, { marks: Number(e.target.value) || 0 })} />
              <button aria-label="Remove" className="text-danger"
                onClick={() => setD({ ...d, marks: d.marks.filter((_, j) => j !== i) })}>
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          <div className="flex items-center justify-between">
            <button className="flex items-center gap-1 text-sm text-neon"
              onClick={() => setD({ ...d, marks: [...d.marks, { section: '', subject: '', marks: 0 }] })}>
              <Plus size={14} /> সারি যোগ করুন
            </button>
            <p className="text-sm">মোট: <span className="font-bold text-neon">{total}</span></p>
          </div>
        </div>
      )}

      <label className="block text-xs text-gray-400">নোট (যাচাই করা তথ্য, লিংক, তারিখ)
        <textarea rows={3} className={input} value={d.notes}
          onChange={(e) => setD({ ...d, notes: e.target.value })} />
      </label>

      <div className="flex items-center gap-3">
        <button onClick={save}
          className="rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black">
          সংরক্ষণ করুন
        </button>
        {msg && <span className="text-sm text-neon">{msg}</span>}
      </div>
    </div>
  )
}

export default function EducationPlans() {
  const rows = useLiveQuery(() => db.educationPlans.toArray(), [])
  const active = useLiveQuery(() => db.settings.get('activePlan'), [])

  // প্রথমবার চার প্ল্যান বসানো (ট্রানজাকশনে, তাই দুবার বসবে না)
  useEffect(() => {
    db.transaction('rw', db.educationPlans, async () => {
      if ((await db.educationPlans.count()) === 0) {
        await db.educationPlans.bulkAdd(seed)
      }
    })
  }, [])

  const plans = ((rows ?? []) as unknown as Plan[]).sort((a, b) =>
    a.plan.localeCompare(b.plan))
  const activeKey = (active?.value as string | undefined) ?? 'A'

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-neon">Education Plans</h2>
        <p className="text-sm text-gray-400">
          সক্রিয় প্ল্যান আপনি নিজে বেছে নেবেন। ফলাফল জানার পর পরিবর্তন করুন।
        </p>
      </div>
      {rows === undefined && <p className="text-sm text-gray-400">লোড হচ্ছে...</p>}
      {plans.map((p) => (
        <PlanCard key={p.id} plan={p} active={activeKey === p.plan}
          onActivate={() => db.settings.put({ key: 'activePlan', value: p.plan })} />
      ))}
    </div>
  )
}