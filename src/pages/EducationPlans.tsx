import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Trash2, CheckCircle2 } from 'lucide-react'
import { db } from '../db/db'
import PlanImport from '../components/PlanImport'
import {
  statuses, emptyPlan, normalizePlan, sortPlans, type Plan, type MarkRow,
} from '../lib/planTypes'
import { legacyKind } from '../lib/legacySeed'
import { normKey } from '../lib/textImport'
import { isValidIso } from '../lib/yt/normalize'

const input =
  'w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-neon'

function PlanCard({
  plan, active, onActivate, onDelete,
}: { plan: Plan; active: boolean; onActivate: () => void; onDelete: () => void }) {
  const [d, setD] = useState<Plan>(plan)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [showMarks, setShowMarks] = useState(false)

  // ডেটাবেসে প্ল্যান বদলালে (যেমন ফাইল আমদানি) কার্ড নতুন মান দেখাবে
  const sig = JSON.stringify(plan)
  useEffect(() => {
    setD(plan)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig])

  const total = d.marks.reduce((s, r) => s + (Number(r.marks) || 0), 0)
  const statusOptions = d.status && !statuses.includes(d.status) ? [...statuses, d.status] : statuses

  const setRow = (i: number, patch: Partial<MarkRow>) =>
    setD({ ...d, marks: d.marks.map((r, j) => (j === i ? { ...r, ...patch } : r)) })

  async function save() {
    if (!d.name.trim()) return setErr('প্ল্যানের নাম খালি রাখা যাবে না।')
    if (d.deadline && !isValidIso(d.deadline)) return setErr('ডেডলাইন বৈধ নয় (বছর ২০০৫–আগামী বছর)।')
    setErr('')
    const doc: Plan = {
      ...d, name: d.name.trim(), key: d.key || normKey(d.name), updatedAt: new Date().toISOString(),
    }
    await db.educationPlans.put(doc)
    setMsg('সংরক্ষিত হয়েছে')
    setTimeout(() => setMsg(''), 2000)
  }

  return (
    <div className={`space-y-3 rounded-lg border bg-panel p-4 ${
      active ? 'border-neon active-card' : 'border-border'}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-gray-400">
            {d.priority !== undefined ? `অগ্রাধিকার #${d.priority}` : d.plan ? `Plan ${d.plan}` : 'প্ল্যান'}
            {d.condition && ` · ${d.condition}`}
          </p>
          <h3 className="break-words text-lg font-bold">{d.name}</h3>
          {d.institution && <p className="text-sm text-gray-400">{d.institution}</p>}
        </div>
        <div className="flex items-center gap-3">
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
          <button onClick={onDelete} aria-label="প্ল্যান মুছুন" className="text-danger">
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <label className="text-xs text-gray-400">নাম
          <input className={input} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
        </label>
        <label className="text-xs text-gray-400">প্রতিষ্ঠান
          <input className={input} value={d.institution} onChange={(e) => setD({ ...d, institution: e.target.value })} />
        </label>
        <label className="text-xs text-gray-400">অগ্রাধিকার ক্রম (ছোট সংখ্যা = আগে)
          <input type="number" min={1} className={input} value={d.priority ?? ''}
            onChange={(e) => {
              const v = e.target.value
              setD({ ...d, priority: v === '' ? undefined : Math.max(1, Math.floor(Number(v)) || 1) })
            }} />
        </label>
        <label className="text-xs text-gray-400">অবস্থা
          <select className={input} value={d.status} onChange={(e) => setD({ ...d, status: e.target.value })}>
            <option value="">— নির্ধারিত নয় —</option>
            {statusOptions.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label className="text-xs text-gray-400">লক্ষ্য / ইউনিট
          <input className={input} value={d.target} onChange={(e) => setD({ ...d, target: e.target.value })} />
        </label>
        <label className="text-xs text-gray-400">ডেডলাইন
          <input type="date" className={input} value={d.deadline} onChange={(e) => setD({ ...d, deadline: e.target.value })} />
        </label>
        <label className="text-xs text-gray-400">পছন্দের বিষয়
          <input className={input} value={d.preferred} onChange={(e) => setD({ ...d, preferred: e.target.value })} />
        </label>
        <label className="text-xs text-gray-400 md:col-span-2">বিষয়সমূহ (কমা দিয়ে)
          <input className={input} value={d.subjects} onChange={(e) => setD({ ...d, subjects: e.target.value })} />
        </label>
        <label className="text-xs text-gray-400 md:col-span-3">শর্ত (কখন এই প্ল্যান সক্রিয় হবে)
          <input className={input} value={d.condition} onChange={(e) => setD({ ...d, condition: e.target.value })} />
        </label>
      </div>

      <label className="block text-xs text-gray-400">প্রয়োজনীয়তা / কাগজপত্র
        <textarea rows={2} className={input} value={d.requirements}
          onChange={(e) => setD({ ...d, requirements: e.target.value })} />
      </label>

      {(d.marks.length > 0 || showMarks) ? (
        <div className="space-y-2">
          <p className="text-xs text-gray-400">নম্বর কাঠামো (অফিসিয়াল সার্কুলার দেখে মিলিয়ে নিন)</p>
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
      ) : (
        <button className="flex items-center gap-1 text-sm text-neon" onClick={() => setShowMarks(true)}>
          <Plus size={14} /> নম্বর কাঠামো যোগ করুন
        </button>
      )}

      <label className="block text-xs text-gray-400">নোট (যাচাই করা তথ্য, লিংক, তারিখ)
        <textarea rows={3} className={input} value={d.notes}
          onChange={(e) => setD({ ...d, notes: e.target.value })} />
      </label>

      {err && <p className="text-sm text-danger">{err}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={save}
          className="rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black">
          সংরক্ষণ করুন
        </button>
        {msg && <span className="text-sm text-emerald">{msg}</span>}
        {d.source && <span className="text-[11px] text-gray-500">উৎস: {d.source}</span>}
      </div>
    </div>
  )
}

export default function EducationPlans() {
  const rows = useLiveQuery(() => db.educationPlans.toArray(), [])
  const activeRow = useLiveQuery(() => db.settings.get('activePlanId'), [])
  const [name, setName] = useState('')
  const [addErr, setAddErr] = useState('')

  const plans = useMemo(
    () => (rows ?? []).map((r) => normalizePlan(r)).sort(sortPlans), [rows])
  const activeId = typeof activeRow?.value === 'number' ? activeRow.value : undefined
  const pristine = plans.filter((p) => legacyKind(p) === 'pristine')
  const edited = plans.filter((p) => legacyKind(p) === 'edited')

  async function activate(p: Plan) {
    if (p.id !== undefined) await db.settings.put({ key: 'activePlanId', value: p.id })
  }

  async function deletePlan(p: Plan) {
    if (p.id === undefined) return
    if (!confirm(`"${p.name}" মুছে ফেলবেন? এটি ফেরানো যাবে না।`)) return
    await db.educationPlans.delete(p.id)
    if (activeId === p.id) await db.settings.delete('activePlanId')
  }

  async function removePristine() {
    const ids = pristine.map((p) => p.id).filter((x): x is number => x !== undefined)
    if (!confirm(`${ids.length}টি অপরিবর্তিত ডিফল্ট প্ল্যান মুছবেন? (আপনার বদলানো প্ল্যান থাকবে)`)) return
    await db.educationPlans.bulkDelete(ids)
    if (activeId !== undefined && ids.includes(activeId)) await db.settings.delete('activePlanId')
  }

  async function addManual() {
    const n = name.trim()
    if (!n) return setAddErr('প্ল্যানের নাম দিন।')
    if (n.length > 120) return setAddErr('নাম ১২০ অক্ষরের বেশি।')
    const key = normKey(n)
    if (!key) return setAddErr('নামে অন্তত একটি অক্ষর বা সংখ্যা থাকতে হবে।')
    if (plans.some((p) => p.key === key)) return setAddErr('এই নামে প্ল্যান আগেই আছে।')
    await db.educationPlans.add({ ...emptyPlan(n), source: 'হাতে যোগ', updatedAt: new Date().toISOString() })
    setName('')
    setAddErr('')
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-neon">Education Plans</h2>
        <p className="text-sm text-gray-400">
          প্ল্যান শুধু আপনার ফাইল বা হাতে দেওয়া তথ্য থেকে তৈরি হয়। সক্রিয় প্ল্যান আপনি নিজে বেছে নেবেন।
        </p>
      </div>

      <PlanImport />

      <div className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-panel p-4">
        <label className="min-w-[14rem] flex-1 text-xs text-gray-400">ফাইল ছাড়া হাতে নতুন প্ল্যান যোগ
          <input className={input} placeholder="প্ল্যানের নাম" value={name}
            onChange={(e) => setName(e.target.value)} />
        </label>
        <button onClick={addManual}
          className="rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black">যোগ করুন</button>
        {addErr && <p className="w-full text-sm text-danger">{addErr}</p>}
      </div>

      {(pristine.length > 0 || edited.length > 0) && (
        <div className="space-y-2 rounded-lg border border-warning/50 bg-warning/10 p-4 text-sm">
          <p className="font-semibold text-warning">পুরনো সংস্করণের ডিফল্ট প্ল্যান পাওয়া গেছে</p>
          <p className="text-gray-300">
            অ্যাপের আগের সংস্করণ নিজে থেকে KU, DCU, China ও Income প্ল্যান বসাত। {pristine.length}টি এখনো অপরিবর্তিত,
            {' '}{edited.length}টি আপনি বদলেছেন। আমি কিছু নিজে মুছিনি।
          </p>
          {pristine.length > 0 && (
            <button onClick={removePristine}
              className="rounded-lg border border-warning px-3 py-1.5 text-warning">
              অপরিবর্তিত {pristine.length}টি ডিফল্ট প্ল্যান সরান
            </button>
          )}
          {edited.length > 0 && (
            <p className="text-xs text-gray-400">আপনার বদলানো প্ল্যান থাকবে। চাইলে কার্ডের ট্র্যাশ আইকনে নিজে মুছুন।</p>
          )}
        </div>
      )}

      {rows === undefined && <p className="text-sm text-gray-400">লোড হচ্ছে...</p>}

      {rows !== undefined && plans.length === 0 && (
        <div className="rounded-lg border border-border bg-panel p-6 text-center text-sm text-gray-400">
          এখনো কোনো Education Plan যোগ করা হয়নি। CSV/Excel ফাইল Import করে শুরু করুন।
        </div>
      )}

      {plans.map((p) => (
        <PlanCard key={p.id} plan={p} active={activeId === p.id}
          onActivate={() => activate(p)} onDelete={() => deletePlan(p)} />
      ))}
    </div>
  )
}