import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Pencil, Trash2, ShieldAlert } from 'lucide-react'
import { db } from '../db/db'

type Lab = {
  id?: number
  type: string
  name: string
  platform: string
  difficulty: string
  category: string
  startDate: string
  completedDate: string
  timeMinutes: number
  status: string
  learned: string
  commands: string
  evidence: string
  notes: string
}

const types = ['TryHackMe / Room', 'VirtualBox Lab', 'Personal Project']
const statuses = ['Not started', 'In progress', 'Completed']
const difficulties = ['Easy', 'Medium', 'Hard', 'Insane']

const empty = (): Omit<Lab, 'id'> => ({
  type: types[0], name: '', platform: 'TryHackMe', difficulty: 'Easy',
  category: '', startDate: '', completedDate: '', timeMinutes: 0,
  status: 'Not started', learned: '', commands: '', evidence: '', notes: '',
})

const input =
  'w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-neon'

export default function LabsTracker() {
  const rows = useLiveQuery(() => db.labs.toArray(), [])
  const [form, setForm] = useState(empty())
  const [editingId, setEditingId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [fType, setFType] = useState('')
  const [fStatus, setFStatus] = useState('')
  const [search, setSearch] = useState('')

  const all = (rows ?? []) as unknown as Lab[]
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [k]: v }))

  async function save() {
    if (!form.name.trim()) return setError('নাম দিতে হবে।')
    if (form.timeMinutes < 0) return setError('সময় ঋণাত্মক হতে পারে না।')
    if (form.status === 'Completed' && !form.completedDate)
      return setError('Completed করতে হলে সম্পন্নের তারিখ দিন।')
    if (form.startDate && form.completedDate && form.completedDate < form.startDate)
      return setError('সম্পন্নের তারিখ শুরুর আগে হতে পারে না।')
    if (editingId !== null) await db.labs.update(editingId, form)
    else await db.labs.add(form)
    setForm(empty())
    setEditingId(null)
    setError('')
  }

  function startEdit(l: Lab) {
    const { id, ...rest } = l
    setForm(rest)
    setEditingId(id ?? null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function remove(id?: number) {
    if (id !== undefined && confirm('মুছে ফেলবেন?')) await db.labs.delete(id)
  }

  const q = search.trim().toLowerCase()
  const shown = all
    .filter((l) => (!fType || l.type === fType) && (!fStatus || l.status === fStatus))
    .filter((l) => !q || [l.name, l.category, l.learned, l.commands, l.notes]
      .join(' ').toLowerCase().includes(q))
    .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''))

  const done = all.filter((l) => l.status === 'Completed').length
  const totalMin = all.reduce((s, l) => s + (l.timeMinutes || 0), 0)

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-neon">TryHackMe & Labs</h2>

      <div className="flex gap-3 rounded-lg border border-danger/50 bg-danger/10 p-4 text-sm">
        <ShieldAlert className="shrink-0 text-danger" size={20} />
        <p className="text-gray-300">
          শুধু বৈধ প্ল্যাটফর্ম, নিজের VirtualBox ল্যাব বা লিখিত অনুমতি আছে এমন সিস্টেমে
          অনুশীলন করুন। নোটে পাসওয়ার্ড, টোকেন বা ক্লায়েন্টের তথ্য রাখবেন না।
        </p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          ['মোট এন্ট্রি', all.length],
          ['Completed', `${done}/${all.length}`],
          ['মোট সময়', `${(totalMin / 60).toFixed(1)} ঘণ্টা`],
        ].map(([l, v]) => (
          <div key={l as string} className="rounded-lg border border-border bg-panel p-3">
            <p className="text-xs text-gray-400">{l}</p>
            <p className="text-lg font-bold text-neon">{v}</p>
          </div>
        ))}
      </div>

      <div className="space-y-3 rounded-lg border border-border bg-panel p-4">
        <h3 className="font-semibold">{editingId !== null ? 'সম্পাদনা' : 'নতুন এন্ট্রি'}</h3>
        <div className="grid gap-3 md:grid-cols-3">
          <label className="text-xs text-gray-400">ধরন
            <select className={input} value={form.type} onChange={(e) => set('type', e.target.value)}>
              {types.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label className="text-xs text-gray-400">নাম (Room / ল্যাব / প্রজেক্ট) *
            <input className={input} value={form.name} onChange={(e) => set('name', e.target.value)} />
          </label>
          <label className="text-xs text-gray-400">প্ল্যাটফর্ম
            <input className={input} value={form.platform} onChange={(e) => set('platform', e.target.value)} />
          </label>
          <label className="text-xs text-gray-400">কঠিনতা
            <select className={input} value={form.difficulty} onChange={(e) => set('difficulty', e.target.value)}>
              {difficulties.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label className="text-xs text-gray-400">ক্যাটাগরি
            <input className={input} placeholder="যেমন: Web, Linux" value={form.category}
              onChange={(e) => set('category', e.target.value)} />
          </label>
          <label className="text-xs text-gray-400">অবস্থা
            <select className={input} value={form.status} onChange={(e) => set('status', e.target.value)}>
              {statuses.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label className="text-xs text-gray-400">শুরুর তারিখ
            <input type="date" className={input} value={form.startDate} onChange={(e) => set('startDate', e.target.value)} />
          </label>
          <label className="text-xs text-gray-400">সম্পন্নের তারিখ
            <input type="date" className={input} value={form.completedDate} onChange={(e) => set('completedDate', e.target.value)} />
          </label>
          <label className="text-xs text-gray-400">ব্যয়িত সময় (মিনিট)
            <input type="number" min={0} className={input} value={form.timeMinutes}
              onChange={(e) => set('timeMinutes', Number(e.target.value) || 0)} />
          </label>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-xs text-gray-400">কী শিখেছি
            <textarea rows={3} className={input} value={form.learned} onChange={(e) => set('learned', e.target.value)} />
          </label>
          <label className="text-xs text-gray-400">যে কমান্ড প্র্যাকটিস করেছি
            <textarea rows={3} className={input} value={form.commands} onChange={(e) => set('commands', e.target.value)} />
          </label>
          <label className="text-xs text-gray-400">প্রমাণ (সার্টিফিকেট/প্রোফাইল লিংক)
            <input className={input} placeholder="https://..." value={form.evidence}
              onChange={(e) => set('evidence', e.target.value)} />
          </label>
          <label className="text-xs text-gray-400">নোট / VirtualBox কনফিগ (RAM, নেটওয়ার্ক মোড ইত্যাদি)
            <textarea rows={2} className={input} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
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
        <h3 className="font-semibold">এন্ট্রি ({shown.length}/{all.length})</h3>
        <div className="grid gap-2 md:grid-cols-3">
          <input className={input} placeholder="সার্চ..." value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className={input} value={fType} onChange={(e) => setFType(e.target.value)}>
            <option value="">সব ধরন</option>
            {types.map((t) => <option key={t}>{t}</option>)}
          </select>
          <select className={input} value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
            <option value="">সব অবস্থা</option>
            {statuses.map((t) => <option key={t}>{t}</option>)}
          </select>
        </div>
        {rows === undefined && <p className="text-sm text-gray-400">লোড হচ্ছে...</p>}
        {rows && shown.length === 0 && (
          <p className="rounded-lg border border-border bg-panel p-4 text-sm text-gray-400">
            কোনো এন্ট্রি নেই।
          </p>
        )}
        {shown.map((l) => (
          <div key={l.id} className="flex items-start justify-between gap-3 rounded-lg border border-border bg-panel p-3">
            <div className="min-w-0 text-sm">
              <p className="font-semibold">{l.name}</p>
              <p className="text-xs text-gray-400">
                {l.type} · {l.platform} · {l.difficulty}
                {l.category && ` · ${l.category}`} · {l.status}
                {l.timeMinutes > 0 && ` · ${l.timeMinutes} মিনিট`}
              </p>
              {l.evidence.startsWith('http') && (
                <a href={l.evidence} target="_blank" rel="noreferrer" className="text-xs text-neon underline">প্রমাণ</a>
              )}
            </div>
            <div className="flex shrink-0 gap-3">
              <button onClick={() => startEdit(l)} aria-label="Edit"><Pencil size={16} /></button>
              <button onClick={() => remove(l.id)} aria-label="Delete" className="text-danger"><Trash2 size={16} /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}