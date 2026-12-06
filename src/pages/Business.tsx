import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Pencil, Trash2 } from 'lucide-react'
import { db, type RoadmapCategory } from '../db/db'
import RoadmapImport from '../components/RoadmapImport'
import { normKey } from '../lib/textImport'
import {
  MS_STATUSES, LIMITS, normalizeMilestone, msKey, catNameOf, mapById,
  isValidRoadmapDate, type Milestone,
} from '../lib/roadmap'

const input =
  'w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-neon'

type MsForm = {
  title: string
  categoryId: number | ''
  status: string
  targetDate: string
  notes: string
}
const emptyForm = (): MsForm => ({ title: '', categoryId: '', status: '', targetDate: '', notes: '' })

const statusColor = (s: string) =>
  s === 'Done' ? 'text-emerald' : s === 'In progress' ? 'text-neon' : 'text-gray-400'

export default function Business() {
  const catRows = useLiveQuery(() => db.roadmapCategories.toArray(), [])
  const msRows = useLiveQuery(() => db.milestones.toArray(), [])

  const categories = useMemo(
    () => [...(catRows ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [catRows],
  )
  const byId = useMemo(() => mapById(categories), [categories])
  const milestones = useMemo(() => (msRows ?? []).map((r) => normalizeMilestone(r)), [msRows])

  // ক্যাটাগরি ফর্ম
  const [cName, setCName] = useState('')
  const [cType, setCType] = useState('')
  const [cErr, setCErr] = useState('')
  const [editCat, setEditCat] = useState<number | null>(null)
  const [eName, setEName] = useState('')
  const [eType, setEType] = useState('')
  const [eErr, setEErr] = useState('')

  // মাইলস্টোন ফর্ম
  const [form, setForm] = useState<MsForm>(emptyForm())
  const [editingId, setEditingId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')
  const [fCat, setFCat] = useState<number | ''>('')
  const [fStatus, setFStatus] = useState('')
  const [search, setSearch] = useState('')

  const counts = useMemo(() => {
    const m = new Map<number, number>()
    milestones.forEach((x) => {
      if (x.categoryId !== undefined) m.set(x.categoryId, (m.get(x.categoryId) ?? 0) + 1)
    })
    return m
  }, [milestones])

  // ক্যাটাগরির সাথে সংযুক্ত নয় এমন (পুরনো) মাইলস্টোন
  const legacy = milestones.filter((m) => m.categoryId === undefined || !byId.has(m.categoryId))
  const legacyNames = useMemo(() => {
    const g = new Map<string, string>()
    legacy.forEach((m) => {
      const n = m.area.trim()
      const k = normKey(n)
      if (k && !g.has(k)) g.set(k, n)
    })
    return [...g.values()]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [milestones, byId])
  const legacyNoArea = legacy.filter((m) => !normKey(m.area)).length

  async function addCategory() {
    const name = cName.trim()
    const type = cType.trim()
    if (!name) return setCErr('ক্যাটাগরির নাম দিন।')
    if (name.length > LIMITS.cat) return setCErr(`নাম ${LIMITS.cat} অক্ষরের বেশি।`)
    if (type.length > LIMITS.type) return setCErr(`ধরন ${LIMITS.type} অক্ষরের বেশি।`)
    const key = normKey(name)
    if (!key) return setCErr('নামে অন্তত একটি অক্ষর বা সংখ্যা থাকতে হবে।')
    if (categories.some((c) => c.key === key)) return setCErr('এই নামে ক্যাটাগরি আগেই আছে।')
    try {
      await db.roadmapCategories.add({
        key, name, type, createdAt: new Date().toISOString(), source: 'হাতে যোগ',
      })
    } catch {
      return setCErr('সংরক্ষণ ব্যর্থ (নামটি আগেই থাকতে পারে)।')
    }
    setCName(''); setCType(''); setCErr('')
  }

  function startEditCat(c: RoadmapCategory) {
    setEditCat(c.id ?? null)
    setEName(c.name)
    setEType(c.type)
    setEErr('')
  }

  async function saveCat(c: RoadmapCategory) {
    if (c.id === undefined) return
    const id = c.id
    const name = eName.trim()
    const type = eType.trim()
    if (!name) return setEErr('নাম খালি রাখা যাবে না।')
    if (name.length > LIMITS.cat) return setEErr(`নাম ${LIMITS.cat} অক্ষরের বেশি।`)
    if (type.length > LIMITS.type) return setEErr(`ধরন ${LIMITS.type} অক্ষরের বেশি।`)
    const key = normKey(name)
    if (!key) return setEErr('নামে অন্তত একটি অক্ষর বা সংখ্যা থাকতে হবে।')
    if (categories.some((x) => x.id !== id && x.key === key)) return setEErr('এই নামে অন্য ক্যাটাগরি আছে।')
    try {
      await db.transaction('rw', db.roadmapCategories, db.milestones, async () => {
        await db.roadmapCategories.update(id, { name, key, type })
        await db.milestones.filter((m) => m.categoryId === id).modify((m) => { m.area = name })
      })
    } catch {
      return setEErr('সংরক্ষণ ব্যর্থ হয়েছে।')
    }
    setEditCat(null)
  }

  async function deleteCat(c: RoadmapCategory) {
    if (c.id === undefined) return
    const id = c.id
    const n = counts.get(id) ?? 0
    const text = n > 0
      ? `"${c.name}" ক্যাটাগরি মুছবেন? এর ${n}টি মাইলস্টোন মুছবে না, শুধু ক্যাটাগরির সাথে সংযোগ খুলে যাবে (নাম মাইলস্টোনে থেকে যাবে)।`
      : `"${c.name}" ক্যাটাগরি মুছবেন?`
    if (!confirm(text)) return
    await db.transaction('rw', db.roadmapCategories, db.milestones, async () => {
      await db.milestones.filter((m) => m.categoryId === id).modify((m) => { delete m.categoryId })
      await db.roadmapCategories.delete(id)
    })
    if (fCat === id) setFCat('')
    if (form.categoryId === id) setForm((f) => ({ ...f, categoryId: '' }))
  }

  async function migrateLegacy() {
    const groups = new Map<string, { name: string; ids: number[] }>()
    legacy.forEach((m) => {
      const n = m.area.trim()
      const k = normKey(n)
      if (!k || m.id === undefined) return
      const g = groups.get(k) ?? { name: n, ids: [] }
      g.ids.push(m.id)
      groups.set(k, g)
    })
    if (groups.size === 0) return
    const total = [...groups.values()].reduce((s, g) => s + g.ids.length, 0)
    if (!confirm(`${groups.size}টি নাম থেকে ক্যাটাগরি তৈরি করে ${total}টি মাইলস্টোন যুক্ত করবেন? কিছু মোছা হবে না।`)) return
    setMsg(''); setError('')
    try {
      await db.transaction('rw', db.roadmapCategories, db.milestones, async () => {
        for (const [key, g] of groups) {
          const ex = await db.roadmapCategories.where('key').equals(key).first()
          const id = ex?.id ?? await db.roadmapCategories.add({
            key, name: g.name, type: '', createdAt: new Date().toISOString(), source: 'পুরনো মাইলস্টোন থেকে',
          })
          const name = ex?.name ?? g.name
          for (const mid of g.ids) await db.milestones.update(mid, { categoryId: id, area: name })
        }
      })
      setMsg(`${groups.size}টি ক্যাটাগরি তৈরি/মেলানো হয়েছে এবং মাইলস্টোনগুলো যুক্ত হয়েছে।`)
    } catch {
      setError('যুক্ত করা ব্যর্থ হয়েছে। কিছুই বদলায়নি।')
    }
  }

  async function saveMilestone() {
    const title = form.title.trim()
    const notes = form.notes.trim()
    if (!title) return setError('মাইলস্টোনের শিরোনাম দিন।')
    if (!normKey(title)) return setError('শিরোনামে অন্তত একটি অক্ষর বা সংখ্যা থাকতে হবে।')
    if (title.length > LIMITS.title) return setError(`শিরোনাম ${LIMITS.title} অক্ষরের বেশি।`)
    if (notes.length > LIMITS.notes) return setError(`নোট ${LIMITS.notes} অক্ষরের বেশি।`)
    if (form.categoryId === '') return setError('ক্যাটাগরি বাছুন।')
    const cat = byId.get(form.categoryId)
    if (!cat) return setError('বাছা ক্যাটাগরি পাওয়া যায়নি।')
    if (form.targetDate && !isValidRoadmapDate(form.targetDate)) {
      return setError('লক্ষ্য তারিখ বৈধ নয় (বছর ২০০০–২১০০)।')
    }
    const k = msKey(cat.name, title)
    const dup = milestones.some((m) => m.id !== editingId && msKey(catNameOf(m, byId), m.title) === k)
    if (dup) return setError('এই ক্যাটাগরিতে একই শিরোনামে মাইলস্টোন আগেই আছে।')

    const doc = {
      title, categoryId: cat.id, area: cat.name,
      status: form.status, targetDate: form.targetDate, notes,
    }
    try {
      if (editingId !== null) await db.milestones.update(editingId, doc)
      else await db.milestones.add({ ...doc, source: 'হাতে যোগ' })
    } catch {
      return setError('সংরক্ষণ ব্যর্থ হয়েছে।')
    }
    setForm(emptyForm()); setEditingId(null); setError(''); setMsg('')
  }

  function startEdit(m: Milestone) {
    setForm({
      title: m.title,
      categoryId: m.categoryId !== undefined && byId.has(m.categoryId) ? m.categoryId : '',
      status: m.status, targetDate: m.targetDate, notes: m.notes,
    })
    setEditingId(m.id ?? null)
    setError(''); setMsg('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function removeMs(m: Milestone) {
    if (m.id !== undefined && confirm(`"${m.title}" মুছে ফেলবেন?`)) await db.milestones.delete(m.id)
  }

  const q = search.trim().toLowerCase()
  const shown = milestones
    .filter((m) => (fCat === '' || m.categoryId === fCat) && (!fStatus || m.status === fStatus))
    .filter((m) => !q || `${m.title} ${m.notes} ${catNameOf(m, byId)}`.toLowerCase().includes(q))
    .sort((a, b) =>
      (a.targetDate || '9999-99-99').localeCompare(b.targetDate || '9999-99-99') || a.title.localeCompare(b.title))

  const done = milestones.filter((m) => m.status === 'Done').length
  const going = milestones.filter((m) => m.status === 'In progress').length
  const loading = catRows === undefined || msRows === undefined
  const noCats = !loading && categories.length === 0

  const stats: [string, number][] = [
    ['ক্যাটাগরি', categories.length],
    ['মাইলস্টোন', milestones.length],
    ['In progress', going],
    ['Done', done],
  ]

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-neon">Business Roadmap</h2>

      <div className="rounded-lg border border-border bg-panel p-4 text-sm text-gray-300">
        ক্যাটাগরি ও মাইলস্টোন শুধু আপনার হাতে দেওয়া বা ফাইল থেকে আমদানি করা তথ্য থেকে তৈরি হয়, কোনো ডিফল্ট নেই।
        এগুলো আপনার লক্ষ্য, অর্জিত ফল নয়। &quot;Done&quot; শুধু তখনই করুন যখন সত্যিই হয়ে গেছে।
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map(([l, v]) => (
          <div key={l} className="rounded-lg border border-border bg-panel p-3">
            <p className="text-xs text-gray-400">{l}</p>
            <p className="mt-1 text-lg font-bold text-neon">{v}</p>
          </div>
        ))}
      </div>

      {legacy.length > 0 && (
        <div className="space-y-2 rounded-lg border border-warning/50 bg-warning/10 p-4 text-sm">
          <p className="font-semibold text-warning">ক্যাটাগরির সাথে সংযুক্ত নয় এমন {legacy.length}টি মাইলস্টোন পাওয়া গেছে</p>
          <p className="text-gray-300">
            আগের সংস্করণে আপনি এই ক্ষেত্রের নামগুলো দিয়েছিলেন:{' '}
            {legacyNames.length > 0 ? legacyNames.join(', ') : 'কোনো নাম নেই'}।
            এই নামগুলো থেকে ক্যাটাগরি তৈরি করে যুক্ত করা যায়। কিছু মোছা বা বদলানো হবে না।
            {legacyNoArea > 0 && ` ${legacyNoArea}টিতে ক্ষেত্রের নামই নেই, ওগুলো নিজে সম্পাদনা করে ক্যাটাগরি বাছতে হবে।`}
          </p>
          {legacyNames.length > 0 && (
            <button onClick={migrateLegacy} className="rounded-lg bg-neon px-3 py-1.5 font-semibold text-black">
              নামগুলো থেকে ক্যাটাগরি তৈরি করে যুক্ত করুন
            </button>
          )}
        </div>
      )}

      {msg && <p className="text-sm text-emerald">{msg}</p>}

      <RoadmapImport />

      <div className="space-y-3 rounded-lg border border-border bg-panel p-4">
        <h3 className="font-semibold">ক্যাটাগরি ({categories.length})</h3>
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-[12rem] flex-1 text-xs text-gray-400">নাম *
            <input className={input} value={cName} onChange={(e) => setCName(e.target.value)} />
          </label>
          <label className="min-w-[10rem] flex-1 text-xs text-gray-400">ধরন (ঐচ্ছিক)
            <input className={input} value={cType} onChange={(e) => setCType(e.target.value)} />
          </label>
          <button onClick={addCategory} className="rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black">
            যোগ করুন
          </button>
        </div>
        {cErr && <p className="text-sm text-danger">{cErr}</p>}

        {loading && <p className="text-sm text-gray-400">লোড হচ্ছে...</p>}
        {noCats && (
          <p className="rounded-lg border border-border bg-bg/40 p-4 text-sm text-gray-400">
            এখনো কোনো ক্যাটাগরি যোগ করা হয়নি। উপরে নাম লিখে যোগ করুন, অথবা CSV/Excel ফাইল Import করুন।
          </p>
        )}
        {categories.map((c) => (
          <div key={c.id} className="rounded-lg border border-border bg-bg/40 p-3">
            {editCat === c.id ? (
              <div className="space-y-2">
                <div className="grid gap-2 md:grid-cols-2">
                  <input className={input} value={eName} onChange={(e) => setEName(e.target.value)} aria-label="নাম" />
                  <input className={input} value={eType} onChange={(e) => setEType(e.target.value)} aria-label="ধরন" />
                </div>
                {eErr && <p className="text-sm text-danger">{eErr}</p>}
                <div className="flex gap-2">
                  <button onClick={() => saveCat(c)} className="rounded-lg bg-neon px-3 py-1.5 text-sm font-semibold text-black">সংরক্ষণ</button>
                  <button onClick={() => setEditCat(null)} className="rounded-lg border border-border px-3 py-1.5 text-sm">বাতিল</button>
                </div>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 text-sm">
                  <p className="break-words font-semibold">{c.name}</p>
                  <p className="text-xs text-gray-400">
                    {c.type ? `ধরন: ${c.type} · ` : ''}{counts.get(c.id as number) ?? 0}টি মাইলস্টোন
                  </p>
                </div>
                <div className="flex shrink-0 gap-3">
                  <button onClick={() => startEditCat(c)} aria-label="ক্যাটাগরি সম্পাদনা"><Pencil size={16} /></button>
                  <button onClick={() => deleteCat(c)} aria-label="ক্যাটাগরি মুছুন" className="text-danger"><Trash2 size={16} /></button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="space-y-3 rounded-lg border border-border bg-panel p-4">
        <h3 className="font-semibold">{editingId !== null ? 'মাইলস্টোন সম্পাদনা' : 'নতুন মাইলস্টোন'}</h3>
        {noCats && <p className="text-sm text-gray-400">মাইলস্টোন যোগ করতে আগে একটি ক্যাটাগরি যোগ করুন বা আমদানি করুন।</p>}
        <div className="grid gap-3 md:grid-cols-3">
          <label className="text-xs text-gray-400 md:col-span-3">শিরোনাম *
            <input className={input} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </label>
          <label className="text-xs text-gray-400">ক্যাটাগরি *
            <select className={input} disabled={categories.length === 0} value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value ? Number(e.target.value) : '' })}>
              <option value="">{categories.length === 0 ? '— কোনো ক্যাটাগরি নেই —' : '— বাছুন —'}</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="text-xs text-gray-400">অবস্থা
            <select className={input} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="">— নির্ধারিত নয় —</option>
              {MS_STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className="text-xs text-gray-400">লক্ষ্য তারিখ
            <input type="date" className={input} value={form.targetDate}
              onChange={(e) => setForm({ ...form, targetDate: e.target.value })} />
          </label>
          <label className="text-xs text-gray-400 md:col-span-3">নোট
            <textarea rows={3} className={input} value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </label>
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex gap-2">
          <button onClick={saveMilestone} disabled={categories.length === 0}
            className="rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black disabled:opacity-40">
            {editingId !== null ? 'আপডেট করুন' : 'সংরক্ষণ করুন'}
          </button>
          {editingId !== null && (
            <button className="rounded-lg border border-border px-4 py-2 text-sm"
              onClick={() => { setForm(emptyForm()); setEditingId(null); setError('') }}>বাতিল</button>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="font-semibold">মাইলস্টোন ({shown.length}/{milestones.length})</h3>
        <div className="grid gap-2 md:grid-cols-3">
          <input className={input} placeholder="সার্চ..." value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className={input} value={fCat} onChange={(e) => setFCat(e.target.value ? Number(e.target.value) : '')}>
            <option value="">সব ক্যাটাগরি</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select className={input} value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
            <option value="">সব অবস্থা</option>
            {MS_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        {!loading && milestones.length === 0 && (
          <p className="rounded-lg border border-border bg-panel p-4 text-sm text-gray-400">
            এখনো কোনো মাইলস্টোন নেই। ক্যাটাগরি যোগ করে নিজে লিখুন, অথবা ফাইল Import করুন।
          </p>
        )}
        {!loading && milestones.length > 0 && shown.length === 0 && (
          <p className="rounded-lg border border-border bg-panel p-4 text-sm text-gray-400">এই ফিল্টারে কিছু মেলেনি।</p>
        )}
        {shown.map((m) => {
          const linked = m.categoryId !== undefined && byId.has(m.categoryId)
          return (
            <div key={m.id} className="flex items-start justify-between gap-3 rounded-lg border border-border bg-panel p-3">
              <div className="min-w-0 text-sm">
                <p className="break-words font-semibold">{m.title}</p>
                <p className="text-xs text-gray-400">
                  {catNameOf(m, byId) || 'ক্যাটাগরি নেই'}
                  {!linked && <span className="text-warning"> (সংযুক্ত নয়)</span>}
                  {' · '}
                  {m.status ? <span className={statusColor(m.status)}>{m.status}</span> : 'অবস্থা দেওয়া নেই'}
                  {m.targetDate && ` · লক্ষ্য ${m.targetDate}`}
                </p>
                {m.notes && <p className="mt-1 whitespace-pre-line break-words text-xs text-gray-500">{m.notes}</p>}
              </div>
              <div className="flex shrink-0 gap-3">
                <button onClick={() => startEdit(m)} aria-label="সম্পাদনা"><Pencil size={16} /></button>
                <button onClick={() => removeMs(m)} aria-label="মুছুন" className="text-danger"><Trash2 size={16} /></button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}