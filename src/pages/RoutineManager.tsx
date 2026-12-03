import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Pencil, Trash2 } from 'lucide-react'
import { db, type Routine } from '../db/db'
import RoutineImport from '../components/RoutineImport'

const baseCategories = ['Education', 'Cybersecurity', 'Freelancing', 'YouTube', 'Business', 'Personal']
const priorities: Routine['priority'][] = ['Low', 'Medium', 'High']
const repeats: Routine['repeat'][] = ['Daily', 'Weekly', 'Custom']

type Form = Omit<Routine, 'id'>
const empty = (): Form => ({
  name: '', category: baseCategories[0], startTime: '06:00', endTime: '07:00',
  priority: 'Medium', repeat: 'Daily', done: false,
})

const input =
  'w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-neon'

export default function RoutineManager() {
  const rows = useLiveQuery(() => db.routines.toArray(), [])
  const [form, setForm] = useState<Form>(empty())
  const [editingId, setEditingId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [fCat, setFCat] = useState('')
  const [fRep, setFRep] = useState('')

  const all = rows ?? []
  const categories = useMemo(
    () => Array.from(new Set([...baseCategories, ...all.map((r) => r.category).filter(Boolean)])),
    [all],
  )
  const formCategories = categories.includes(form.category) ? categories : [...categories, form.category]
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }))

  async function save() {
    if (!form.name.trim()) return setError('কাজের নাম দিন।')
    const hasTime = form.startTime || form.endTime
    if (hasTime && (!form.startTime || !form.endTime)) {
      return setError('শুরু ও শেষ দুটোই দিন, অথবা দুটোই ফাঁকা রাখুন।')
    }
    if (hasTime && form.endTime <= form.startTime) return setError('শেষ সময় শুরুর পরে হতে হবে।')
    if (editingId !== null) await db.routines.update(editingId, form)
    else await db.routines.add(form)
    setForm(empty())
    setEditingId(null)
    setError('')
  }

  function startEdit(r: Routine) {
    const { id, ...rest } = r
    setForm(rest)
    setEditingId(id ?? null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function remove(id?: number) {
    if (id !== undefined && confirm('মুছে ফেলবেন?')) await db.routines.delete(id)
  }

  async function toggle(r: Routine) {
    if (r.id !== undefined) await db.routines.update(r.id, { done: !r.done })
  }

  async function resetAll() {
    if (confirm('সব টিক তুলে নেবেন? (নতুন দিনের জন্য)')) {
      await db.routines.toCollection().modify({ done: false })
    }
  }

  const shown = all
    .filter((r) => (!fCat || r.category === fCat) && (!fRep || r.repeat === fRep))
    .sort((a, b) => (a.startTime || '99:99').localeCompare(b.startTime || '99:99'))
  const doneCount = shown.filter((r) => r.done).length
  const pct = shown.length ? Math.round((doneCount / shown.length) * 100) : 0
  const pColor = { High: 'text-danger', Medium: 'text-neon', Low: 'text-gray-400' }

  const timeText = (r: Routine) =>
    r.startTime && r.endTime
      ? `${r.startTime}–${r.endTime}`
      : r.plannedMinutes ? `${r.plannedMinutes} মিনিট` : 'সময় নেই'

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-neon">Routine Manager</h2>

      <div className="rounded-lg border border-border bg-panel p-4">
        <div className="flex items-center justify-between text-sm">
          <span>সম্পন্ন: {doneCount}/{shown.length}</span>
          <span className="font-bold text-neon">{pct}%</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded bg-border">
          <div className="h-full bg-neon" style={{ width: `${pct}%` }} />
        </div>
        <button onClick={resetAll} className="mt-3 text-xs text-neon underline">
          সব রিসেট (নতুন দিন)
        </button>
      </div>

      <RoutineImport />

      <div className="space-y-3 rounded-lg border border-border bg-panel p-4">
        <h3 className="font-semibold">{editingId !== null ? 'সম্পাদনা' : 'নতুন রুটিন'}</h3>
        <div className="grid gap-3 md:grid-cols-3">
          <label className="text-xs text-gray-400 md:col-span-3">কাজের নাম *
            <input className={input} value={form.name} onChange={(e) => set('name', e.target.value)} />
          </label>
          <label className="text-xs text-gray-400">ক্যাটাগরি
            <select className={input} value={form.category} onChange={(e) => set('category', e.target.value)}>
              {formCategories.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="text-xs text-gray-400">শুরু
            <input type="time" className={input} value={form.startTime} onChange={(e) => set('startTime', e.target.value)} />
          </label>
          <label className="text-xs text-gray-400">শেষ
            <input type="time" className={input} value={form.endTime} onChange={(e) => set('endTime', e.target.value)} />
          </label>
          <label className="text-xs text-gray-400">অগ্রাধিকার
            <select className={input} value={form.priority}
              onChange={(e) => set('priority', e.target.value as Routine['priority'])}>
              {priorities.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
          <label className="text-xs text-gray-400">পুনরাবৃত্তি
            <select className={input} value={form.repeat}
              onChange={(e) => set('repeat', e.target.value as Routine['repeat'])}>
              {repeats.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex gap-2">
          <button onClick={save} className="rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black">
            {editingId !== null ? 'আপডেট করুন' : 'সংরক্ষণ করুন'}
          </button>
          {editingId !== null && (
            <button className="rounded-lg border border-border px-4 py-2 text-sm"
              onClick={() => { setForm(empty()); setEditingId(null); setError('') }}>বাতিল</button>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <div className="grid gap-2 md:grid-cols-2">
          <select className={input} value={fCat} onChange={(e) => setFCat(e.target.value)}>
            <option value="">সব ক্যাটাগরি</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select className={input} value={fRep} onChange={(e) => setFRep(e.target.value)}>
            <option value="">সব পুনরাবৃত্তি</option>
            {repeats.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        {rows === undefined && <p className="text-sm text-gray-400">লোড হচ্ছে...</p>}
        {rows && shown.length === 0 && (
          <p className="rounded-lg border border-border bg-panel p-4 text-sm text-gray-400">
            কোনো রুটিন নেই।
          </p>
        )}
        {shown.map((r) => (
          <div key={r.id} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-panel p-3">
            <label className="flex min-w-0 items-center gap-3 text-sm">
              <input type="checkbox" checked={r.done} onChange={() => toggle(r)} className="h-4 w-4" />
              <span className={`min-w-0 ${r.done ? 'line-through opacity-50' : ''}`}>
                <span className="font-semibold">{timeText(r)} · {r.name}</span>
                <span className="block text-xs text-gray-400">
                  {r.group && `${r.group} · `}{r.category} · {r.repeat} ·{' '}
                  <span className={pColor[r.priority]}>{r.priority}</span>
                  {r.startDate && ` · শুরু ${r.startDate}`}
                  {r.endDate && ` → ${r.endDate}`}
                </span>
                {r.notes && <span className="block text-xs text-gray-500">{r.notes}</span>}
              </span>
            </label>
            <div className="flex shrink-0 gap-3">
              <button onClick={() => startEdit(r)} aria-label="Edit"><Pencil size={16} /></button>
              <button onClick={() => remove(r.id)} aria-label="Delete" className="text-danger"><Trash2 size={16} /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}