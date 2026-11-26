import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Pencil, Trash2 } from 'lucide-react'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { differenceInCalendarDays, parseISO } from 'date-fns'
import { db } from '../db/db'
import { todayStr } from '../lib/dates'

type Entry = {
  id?: number
  kind: string
  plan: string
  title: string
  date: string
  status: 'Pending' | 'Done'
  score: number
  total: number
  notes: string
}

const kinds = ['আবেদনের ডেডলাইন', 'পরীক্ষার তারিখ', 'মক টেস্ট', 'ফলাফল', 'অন্যান্য']
const plans = ['A (KU)', 'B (DCU)', 'C (China)', 'D (Income)']

const empty = (): Omit<Entry, 'id'> => ({
  kind: kinds[0], plan: plans[0], title: '', date: todayStr(),
  status: 'Pending', score: 0, total: 100, notes: '',
})

const input =
  'w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-neon'

function daysLeft(date: string) {
  const n = differenceInCalendarDays(parseISO(date), new Date())
  if (n === 0) return { text: 'আজ', color: 'text-danger' }
  if (n < 0) return { text: `${-n} দিন আগে`, color: 'text-gray-500' }
  return { text: `${n} দিন বাকি`, color: n <= 7 ? 'text-danger' : 'text-neon' }
}

export default function AdmissionTracker() {
  const rows = useLiveQuery(() => db.admissions.toArray(), [])
  const [form, setForm] = useState(empty())
  const [editingId, setEditingId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [filterPlan, setFilterPlan] = useState('')

  const all = (rows ?? []) as unknown as Entry[]
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [k]: v }))

  async function save() {
    if (!form.title.trim() || !form.date) {
      setError('শিরোনাম ও তারিখ অবশ্যই দিতে হবে।')
      return
    }
    if (form.kind === 'মক টেস্ট') {
      if (form.total <= 0 || form.score < 0 || form.score > form.total) {
        setError('মক টেস্টে স্কোর ০ থেকে মোট নম্বরের মধ্যে হতে হবে।')
        return
      }
    }
    if (editingId !== null) await db.admissions.update(editingId, form)
    else await db.admissions.add(form)
    setForm(empty())
    setEditingId(null)
    setError('')
  }

  function startEdit(e: Entry) {
    const { id, ...rest } = e
    setForm(rest)
    setEditingId(id ?? null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function remove(id?: number) {
    if (id !== undefined && confirm('এই এন্ট্রি মুছে ফেলবেন?')) await db.admissions.delete(id)
  }

  async function toggle(e: Entry) {
    if (e.id === undefined) return
    await db.admissions.update(e.id, { status: e.status === 'Done' ? 'Pending' : 'Done' })
  }

  const shown = all.filter((e) => !filterPlan || e.plan === filterPlan)
  const upcoming = shown
    .filter((e) => e.kind !== 'মক টেস্ট' && e.status === 'Pending' && e.date >= todayStr())
    .sort((a, b) => a.date.localeCompare(b.date))
  const mocks = shown
    .filter((e) => e.kind === 'মক টেস্ট' && e.total > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => ({ date: e.date, percent: Math.round((e.score / e.total) * 100) }))
  const list = [...shown].sort((a, b) => b.date.localeCompare(a.date))

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-neon">Admission Tracker</h2>

      <div className="rounded-lg border border-border bg-panel p-4">
        <p className="mb-2 text-sm font-semibold">আসন্ন তারিখ</p>
        {upcoming.length === 0 ? (
          <p className="text-sm text-gray-500">
            কোনো আসন্ন তারিখ নেই। অফিসিয়াল সাইট থেকে যাচাই করে নিচে যোগ করুন।
          </p>
        ) : (
          upcoming.map((e) => {
            const d = daysLeft(e.date)
            return (
              <div key={e.id} className="flex justify-between border-t border-border py-2 text-sm first:border-0">
                <span>{e.date} · {e.title} <span className="text-gray-500">({e.plan})</span></span>
                <span className={d.color}>{d.text}</span>
              </div>
            )
          })
        )}
      </div>

      <div className="space-y-3 rounded-lg border border-border bg-panel p-4">
        <h3 className="font-semibold">{editingId !== null ? 'এন্ট্রি সম্পাদনা' : 'নতুন এন্ট্রি'}</h3>
        <div className="grid gap-3 md:grid-cols-3">
          <label className="text-xs text-gray-400">ধরন
            <select className={input} value={form.kind} onChange={(e) => set('kind', e.target.value)}>
              {kinds.map((k) => <option key={k}>{k}</option>)}
            </select>
          </label>
          <label className="text-xs text-gray-400">প্ল্যান
            <select className={input} value={form.plan} onChange={(e) => set('plan', e.target.value)}>
              {plans.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
          <label className="text-xs text-gray-400">তারিখ
            <input type="date" className={input} value={form.date}
              onChange={(e) => set('date', e.target.value)} />
          </label>
        </div>
        <label className="block text-xs text-gray-400">শিরোনাম *
          <input className={input} value={form.title}
            placeholder="যেমন: KU C Unit আবেদন শেষ"
            onChange={(e) => set('title', e.target.value)} />
        </label>
        {form.kind === 'মক টেস্ট' && (
          <div className="grid gap-3 md:grid-cols-2">
            <label className="text-xs text-gray-400">প্রাপ্ত নম্বর
              <input type="number" min={0} className={input} value={form.score}
                onChange={(e) => set('score', Number(e.target.value) || 0)} />
            </label>
            <label className="text-xs text-gray-400">মোট নম্বর
              <input type="number" min={1} className={input} value={form.total}
                onChange={(e) => set('total', Number(e.target.value) || 0)} />
            </label>
          </div>
        )}
        <label className="block text-xs text-gray-400">নোট (সূত্র বা লিংক)
          <textarea rows={2} className={input} value={form.notes}
            onChange={(e) => set('notes', e.target.value)} />
        </label>
        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex gap-2">
          <button onClick={save} className="rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black">
            {editingId !== null ? 'আপডেট করুন' : 'সংরক্ষণ করুন'}
          </button>
          {editingId !== null && (
            <button className="rounded-lg border border-border px-4 py-2 text-sm"
              onClick={() => { setForm(empty()); setEditingId(null); setError('') }}>
              বাতিল
            </button>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-border bg-panel p-4">
        <p className="mb-3 text-sm font-semibold">মক টেস্ট স্কোর (%)</p>
        {mocks.length === 0 ? (
          <p className="text-sm text-gray-500">এখনো কোনো মক টেস্ট নেই।</p>
        ) : (
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={mocks}>
                <XAxis dataKey="date" stroke="#8b98a9" fontSize={11} />
                <YAxis domain={[0, 100]} stroke="#8b98a9" fontSize={11} />
                <Tooltip contentStyle={{ background: '#0b1220', border: '1px solid #16233a' }} />
                <Line type="monotone" dataKey="percent" name="%" stroke="#39ff14" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">সব এন্ট্রি ({shown.length})</h3>
          <select className="rounded-lg border border-border bg-bg px-2 py-1 text-sm"
            value={filterPlan} onChange={(e) => setFilterPlan(e.target.value)}>
            <option value="">সব প্ল্যান</option>
            {plans.map((p) => <option key={p}>{p}</option>)}
          </select>
        </div>
        {rows === undefined && <p className="text-sm text-gray-400">লোড হচ্ছে...</p>}
        {rows && list.length === 0 && (
          <p className="rounded-lg border border-border bg-panel p-4 text-sm text-gray-400">
            এখনো কোনো এন্ট্রি নেই।
          </p>
        )}
        {list.map((e) => (
          <div key={e.id} className="flex items-start justify-between gap-3 rounded-lg border border-border bg-panel p-3">
            <div className="min-w-0 text-sm">
              <p className={`font-semibold ${e.status === 'Done' ? 'line-through opacity-60' : ''}`}>
                {e.date} · {e.title}
              </p>
              <p className="text-xs text-gray-400">
                {e.kind} · {e.plan}
                {e.kind === 'মক টেস্ট' && ` · ${e.score}/${e.total}`}
              </p>
              {e.notes && <p className="mt-1 text-xs text-gray-500">{e.notes}</p>}
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <button onClick={() => toggle(e)} className="text-xs text-neon underline">
                {e.status === 'Done' ? 'আবার খুলুন' : 'সম্পন্ন'}
              </button>
              <button onClick={() => startEdit(e)} aria-label="Edit"><Pencil size={16} /></button>
              <button onClick={() => remove(e.id)} aria-label="Delete" className="text-danger">
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}