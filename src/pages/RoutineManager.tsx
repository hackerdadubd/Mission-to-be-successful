import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Pencil, Trash2 } from 'lucide-react'
import { db, type Routine, type DailyRecord } from '../db/db'
import RoutineImport from '../components/RoutineImport'
import { todayStr } from '../lib/dates'
import { isValidIso } from '../lib/yt/normalize'
import { completeRoutine, uncompleteRoutine, setActualMinutes, isActiveOn } from '../lib/routineSync'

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

function MinutesInput({ rec }: { rec: DailyRecord }) {
  const [v, setV] = useState(String(rec.actualMinutes))
  const [err, setErr] = useState('')
  useEffect(() => { setV(String(rec.actualMinutes)) }, [rec.actualMinutes])

  async function commit() {
    const n = Number(v)
    if (v.trim() === '' || !Number.isInteger(n) || n < 0 || n > 1440) {
      setErr('০–১৪৪০')
      setV(String(rec.actualMinutes))
      return
    }
    setErr('')
    if (n !== rec.actualMinutes && rec.id !== undefined) {
      try { await setActualMinutes(rec.id, n) } catch { setErr('ব্যর্থ') }
    }
  }

  return (
    <label className="flex items-center gap-2 text-xs text-gray-400">
      প্রকৃত মিনিট
      <input type="number" min={0} max={1440} value={v}
        onChange={(e) => setV(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
        className="w-20 rounded-lg border border-border bg-bg px-2 py-1 text-sm outline-none focus:border-neon" />
      {err && <span className="text-danger">{err}</span>}
    </label>
  )
}

export default function RoutineManager() {
  const today = todayStr()
  const rows = useLiveQuery(() => db.routines.toArray(), [])
  const [date, setDate] = useState(today)
  const [draft, setDraft] = useState(today)
  const [dateErr, setDateErr] = useState('')
  const [form, setForm] = useState<Form>(empty())
  const [editingId, setEditingId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState<Set<number>>(new Set())
  const [fCat, setFCat] = useState('')
  const [fRep, setFRep] = useState('')
  const [migDate, setMigDate] = useState(today)

  // নির্বাচিত তারিখে এই রুটিনগুলোর সাথে যুক্ত Daily Tracker রেকর্ড
  const linked = useLiveQuery(
    () => db.dailyRecords.where('date').equals(date).filter((r) => r.routineId !== undefined).toArray(),
    [date],
  )
  const doneMap = useMemo(
    () => new Map<number, DailyRecord>((linked ?? []).map((r): [number, DailyRecord] => [r.routineId as number, r])),
    [linked],
  )

  const all = rows ?? []
  const categories = useMemo(
    () => Array.from(new Set([...baseCategories, ...all.map((r) => r.category).filter(Boolean)])),
    [all],
  )
  const formCategories = categories.includes(form.category) ? categories : [...categories, form.category]
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }))
  const legacy = all.filter((r) => r.done)

  function onDraft(v: string) {
    setDraft(v)
    if (isValidIso(v) && v <= today) { setDate(v); setDateErr('') }
    else setDateErr(v ? 'বৈধ তারিখ দিন (আজ বা আগের, বছর ২০০৫ থেকে)।' : '')
  }

  async function toggle(r: Routine) {
    const id = r.id
    if (id === undefined || busy.has(id)) return
    setError(''); setMsg('')
    setBusy((b) => new Set(b).add(id))
    try {
      if (!doneMap.has(id)) {
        const res = await completeRoutine(r, date)
        if (!res.ok) setError(res.error)
      } else {
        const st = await uncompleteRoutine(r, date, false)
        if (st === 'needs-confirm' &&
          confirm('এই রুটিনের Daily Tracker রেকর্ডে আপনার লেখা তথ্য (শেখা/নোট ইত্যাদি) আছে। টিক সরালে রেকর্ডটি মুছে যাবে। এগিয়ে যাবেন?')) {
          await uncompleteRoutine(r, date, true)
        }
      }
    } finally {
      setBusy((b) => { const n = new Set(b); n.delete(id); return n })
    }
  }

  async function migrate() {
    setError(''); setMsg('')
    if (!isValidIso(migDate) || migDate > today) return setError('রেকর্ডের তারিখ বৈধ ও আজ বা আগের হতে হবে।')
    let ok = 0, fail = 0
    for (const r of legacy) {
      const res = await completeRoutine(r, migDate)
      if (res.ok && r.id !== undefined) { await db.routines.update(r.id, { done: false }); ok++ } else fail++
    }
    setMsg(`${ok}টি রুটিনের রেকর্ড ${migDate} তারিখে তৈরি/মেলানো হয়েছে।${fail ? ` ${fail}টি ব্যর্থ।` : ''}`)
  }

  async function clearLegacy() {
    if (!confirm(`${legacy.length}টি পুরনো টিক সরাবেন? কোনো Daily Tracker রেকর্ড তৈরি হবে না।`)) return
    await db.routines.toCollection().filter((r) => r.done).modify({ done: false })
  }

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
    if (id !== undefined &&
      confirm('রুটিনটি মুছবেন? আগে সম্পন্ন করা Daily Tracker রেকর্ডগুলো থেকে যাবে।')) {
      await db.routines.delete(id)
    }
  }

  const shown = all
    .filter((r) => (!fCat || r.category === fCat) && (!fRep || r.repeat === fRep))
    .sort((a, b) => (a.startTime || '99:99').localeCompare(b.startTime || '99:99'))
  const isDone = (r: Routine) => r.id !== undefined && doneMap.has(r.id)
  const counted = shown.filter((r) => isActiveOn(r, date).active || isDone(r))
  const doneCount = counted.filter(isDone).length
  const pct = counted.length ? Math.round((doneCount / counted.length) * 100) : 0
  const pColor = { High: 'text-danger', Medium: 'text-neon', Low: 'text-gray-400' }

  const timeText = (r: Routine) =>
    r.startTime && r.endTime ? `${r.startTime}–${r.endTime}`
      : r.plannedMinutes ? `${r.plannedMinutes} মিনিট (পরিকল্পিত)` : 'সময় নেই'

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-neon">Routine Manager</h2>

      <div className="rounded-lg border border-border bg-panel p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-gray-400">তারিখ
            <input type="date" max={today} className={`${input} mt-1`} value={draft}
              onChange={(e) => onDraft(e.target.value)} />
          </label>
          {date !== today && (
            <button className="rounded-lg border border-border px-3 py-2 text-sm"
              onClick={() => { setDraft(today); setDate(today); setDateErr('') }}>আজকে ফিরুন</button>
          )}
          <p className="text-xs text-gray-400">
            টিক দিলে এই তারিখে Daily Tracker-এ একটি রেকর্ড তৈরি হয়, সরালে মুছে যায়। নতুন দিনে সব নিজে ফাঁকা শুরু হয়।
          </p>
        </div>
        {dateErr && <p className="mt-2 text-sm text-danger">{dateErr}</p>}
        <div className="mt-3 flex items-center justify-between text-sm">
          <span>{date} · সম্পন্ন: {doneCount}/{counted.length}</span>
          <span className="font-bold text-neon">{pct}%</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded bg-border">
          <div className="h-full bg-neon" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {legacy.length > 0 && (
        <div className="space-y-2 rounded-lg border border-warning/50 bg-warning/10 p-4 text-sm">
          <p className="font-semibold text-warning">পুরনো পদ্ধতিতে টিক দেওয়া {legacy.length}টি রুটিন পাওয়া গেছে</p>
          <p className="text-gray-300">
            কোন তারিখে করা হয়েছিল তা সংরক্ষিত নেই, তাই আমি আন্দাজ করিনি। তারিখ বেছে রেকর্ড তৈরি করুন, অথবা শুধু টিক সরান।
            সময় না থাকা রুটিনের প্রকৃত মিনিট 0 থাকবে, পরে নিজে দিতে হবে।
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input type="date" max={today} className="rounded-lg border border-border bg-bg px-2 py-1.5 text-sm"
              value={migDate} onChange={(e) => setMigDate(e.target.value)} />
            <button onClick={migrate} className="rounded-lg bg-neon px-3 py-1.5 font-semibold text-black">
              এই তারিখে রেকর্ড তৈরি করুন
            </button>
            <button onClick={clearLegacy} className="rounded-lg border border-border px-3 py-1.5">
              শুধু পুরনো টিক সরান
            </button>
          </div>
        </div>
      )}

      {msg && <p className="text-sm text-emerald">{msg}</p>}
      {error && !editingId && <p className="text-sm text-danger">{error}</p>}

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
        {error && editingId !== null && <p className="text-sm text-danger">{error}</p>}
        {error && editingId === null && form.name === '' && <p className="text-sm text-danger">{error}</p>}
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
        {shown.map((r) => {
          const rec = r.id !== undefined ? doneMap.get(r.id) : undefined
          const done = !!rec
          const act = isActiveOn(r, date)
          const locked = r.id !== undefined && busy.has(r.id)
          return (
            <div key={r.id} className={`rounded-lg border border-border bg-panel p-3 ${!done && !act.active ? 'opacity-60' : ''}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3 text-sm">
                  <input type="checkbox" checked={done} disabled={locked || (!done && !act.active)}
                    aria-label={`${r.name} সম্পন্ন`} onChange={() => toggle(r)} className="mt-1 h-4 w-4" />
                  <div className={`min-w-0 ${done ? 'opacity-70' : ''}`}>
                    <p className={`font-semibold ${done ? 'line-through' : ''}`}>{timeText(r)} · {r.name}</p>
                    <p className="text-xs text-gray-400">
                      {r.group && `${r.group} · `}{r.category} · {r.repeat} ·{' '}
                      <span className={pColor[r.priority]}>{r.priority}</span>
                      {r.startDate && ` · শুরু ${r.startDate}`}
                      {r.endDate && ` → ${r.endDate}`}
                    </p>
                    {r.notes && <p className="text-xs text-gray-500">{r.notes}</p>}
                    {!done && !act.active && <p className="text-xs text-warning">এই তারিখে প্রযোজ্য নয়: {act.why}</p>}
                  </div>
                </div>
                <div className="flex shrink-0 gap-3">
                  <button onClick={() => startEdit(r)} aria-label="Edit"><Pencil size={16} /></button>
                  <button onClick={() => remove(r.id)} aria-label="Delete" className="text-danger"><Trash2 size={16} /></button>
                </div>
              </div>
              {rec && (
                <div className="mt-2 flex flex-wrap items-center gap-3 pl-7">
                  <MinutesInput rec={rec} />
                  {rec.actualMinutes === 0 && (
                    <span className="text-xs text-warning">
                      সময় 0, তাই পড়ার সময়ে গোনা হচ্ছে না। কত মিনিট করেছেন লিখুন।
                    </span>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}