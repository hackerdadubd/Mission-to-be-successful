import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Pencil, Trash2 } from 'lucide-react'
import { db, type DailyRecord } from '../db/db'
import { todayStr, fmtMinutes, countLines, calcStreak } from '../lib/dates'
import { isValidIso } from '../lib/yt/normalize'
import MonthCalendar from '../components/MonthCalendar'

const methods = [
  'Reading', 'Video learning', 'Practice', 'Hands-on labs',
  'Revision', 'Mock tests', 'Project building',
]

type Form = Omit<DailyRecord, 'id'>

const emptyForm = (): Form => ({
  date: todayStr(), subject: '', topic: '',
  plannedMinutes: 0, actualMinutes: 0, method: methods[0],
  learned: '', practiced: '', completedTasks: '', uncompletedTasks: '',
  difficulty: 3, mistakes: '', tomorrowTarget: '', notes: '',
})

const input =
  'w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-neon'

export default function DailyTracker() {
  const records = useLiveQuery(
    () => db.dailyRecords.orderBy('date').reverse().toArray(), [],
  )
  const [form, setForm] = useState<Form>(emptyForm())
  const [editingId, setEditingId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [methodFilter, setMethodFilter] = useState('')
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'longest'>('newest')
  const [selectedDate, setSelectedDate] = useState<string | null>(null)

  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  async function save() {
    if (!isValidIso(form.date)) {
      setError('তারিখ বৈধ নয় (বছর ২০০৫ থেকে আগামী বছরের মধ্যে হতে হবে)।')
      return
    }
    if (!form.subject.trim()) {
      setError('বিষয় অবশ্যই দিতে হবে।')
      return
    }
    if (form.plannedMinutes < 0 || form.actualMinutes < 0) {
      setError('সময় ঋণাত্মক হতে পারে না।')
      return
    }
    try {
      if (editingId !== null) await db.dailyRecords.update(editingId, form)
      else await db.dailyRecords.add(form)
    } catch (e) {
      setError(
        e instanceof Error && e.name === 'ConstraintError'
          ? 'এই রুটিনের এই তারিখে আগেই একটি রেকর্ড আছে।'
          : 'সংরক্ষণ ব্যর্থ হয়েছে।',
      )
      return
    }
    setForm(emptyForm())
    setEditingId(null)
    setError('')
  }

  function startEdit(r: DailyRecord) {
    const { id, ...rest } = r
    setForm(rest)
    setEditingId(id ?? null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function remove(r: DailyRecord) {
    if (r.id === undefined) return
    const text = r.source === 'routine'
      ? 'এটি রুটিন থেকে তৈরি রেকর্ড। মুছলে Routine Manager-এ ওই তারিখের টিকও উঠে যাবে। মুছবেন?'
      : 'এই রেকর্ডটি মুছে ফেলবেন?'
    if (confirm(text)) await db.dailyRecords.delete(r.id)
  }

  // আজকের হিসাব
  const all = records ?? []
  const today = all.filter((r) => r.date === todayStr())
  const planned = today.reduce((s, r) => s + r.plannedMinutes, 0)
  const actual = today.reduce((s, r) => s + r.actualMinutes, 0)
  const done = today.reduce((s, r) => s + countLines(r.completedTasks), 0)
  const notDone = today.reduce((s, r) => s + countLines(r.uncompletedTasks), 0)
  const timePct = planned ? Math.round((actual / planned) * 100) : 0
  const taskPct = done + notDone ? Math.round((done / (done + notDone)) * 100) : 0
  const streak = calcStreak(all.filter((r) => r.actualMinutes > 0).map((r) => r.date))

  const q = search.trim().toLowerCase()
  const filtered = all.filter(
    (r) =>
      (!selectedDate || r.date === selectedDate) &&
      (!methodFilter || r.method === methodFilter) &&
      (!q ||
        [r.subject, r.topic, r.learned, r.practiced, r.notes]
          .join(' ')
          .toLowerCase()
          .includes(q)),
  )
  const sorted = [...filtered].sort((a, b) =>
    sortBy === 'oldest' ? a.date.localeCompare(b.date)
    : sortBy === 'longest' ? b.actualMinutes - a.actualMinutes
    : b.date.localeCompare(a.date),
  )
  const minutesByDate: Record<string, number> = {}
  all.forEach((r) => {
    minutesByDate[r.date] = (minutesByDate[r.date] ?? 0) + r.actualMinutes
  })

  const methodOptions = form.method && !methods.includes(form.method) ? [...methods, form.method] : methods
  const methodFilterOptions = Array.from(new Set([...methods, ...all.map((r) => r.method).filter(Boolean)]))

  const stats = [
    { label: 'আজকের পড়া', value: fmtMinutes(actual) },
    { label: 'পরিকল্পিত', value: fmtMinutes(planned) },
    { label: 'সময় লক্ষ্য', value: `${timePct}%` },
    { label: 'কাজ সম্পন্ন', value: `${taskPct}%` },
    { label: 'Streak', value: `${streak} দিন` },
  ]

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-neon">Daily Tracker</h2>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg border border-border bg-panel p-3">
            <p className="text-xs text-gray-400">{s.label}</p>
            <p className="mt-1 text-lg font-bold text-neon">{s.value}</p>
          </div>
        ))}
      </div>

      <MonthCalendar
        minutesByDate={minutesByDate}
        selected={selectedDate}
        onSelect={setSelectedDate}
      />

      <div className="space-y-3 rounded-lg border border-border bg-panel p-4">
        <h3 className="font-semibold">
          {editingId !== null ? 'রেকর্ড সম্পাদনা' : 'নতুন রেকর্ড'}
        </h3>
        <div className="grid gap-3 md:grid-cols-3">
          <label className="text-xs text-gray-400">তারিখ
            <input type="date" className={input} value={form.date}
              onChange={(e) => set('date', e.target.value)} />
          </label>
          <label className="text-xs text-gray-400">বিষয় *
            <input className={input} value={form.subject}
              onChange={(e) => set('subject', e.target.value)} />
          </label>
          <label className="text-xs text-gray-400">টপিক
            <input className={input} value={form.topic}
              onChange={(e) => set('topic', e.target.value)} />
          </label>
          <label className="text-xs text-gray-400">পরিকল্পিত সময় (মিনিট)
            <input type="number" min={0} className={input} value={form.plannedMinutes}
              onChange={(e) => set('plannedMinutes', Number(e.target.value) || 0)} />
          </label>
          <label className="text-xs text-gray-400">প্রকৃত সময় (মিনিট)
            <input type="number" min={0} className={input} value={form.actualMinutes}
              onChange={(e) => set('actualMinutes', Number(e.target.value) || 0)} />
          </label>
          <label className="text-xs text-gray-400">শেখার পদ্ধতি
            <select className={input} value={form.method}
              onChange={(e) => set('method', e.target.value)}>
              {methodOptions.map((m) => <option key={m}>{m}</option>)}
            </select>
          </label>
          <label className="text-xs text-gray-400">কঠিনতা (১-৫)
            <select className={input} value={form.difficulty}
              onChange={(e) => set('difficulty', Number(e.target.value))}>
              {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}
            </select>
          </label>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-xs text-gray-400">কী শিখেছি
            <textarea rows={2} className={input} value={form.learned}
              onChange={(e) => set('learned', e.target.value)} />
          </label>
          <label className="text-xs text-gray-400">কী প্র্যাকটিস করেছি
            <textarea rows={2} className={input} value={form.practiced}
              onChange={(e) => set('practiced', e.target.value)} />
          </label>
          <label className="text-xs text-gray-400">সম্পন্ন কাজ (প্রতি লাইনে একটি)
            <textarea rows={3} className={input} value={form.completedTasks}
              onChange={(e) => set('completedTasks', e.target.value)} />
          </label>
          <label className="text-xs text-gray-400">অসম্পন্ন কাজ (প্রতি লাইনে একটি)
            <textarea rows={3} className={input} value={form.uncompletedTasks}
              onChange={(e) => set('uncompletedTasks', e.target.value)} />
          </label>
          <label className="text-xs text-gray-400">ভুলগুলো
            <textarea rows={2} className={input} value={form.mistakes}
              onChange={(e) => set('mistakes', e.target.value)} />
          </label>
          <label className="text-xs text-gray-400">আগামীকালের লক্ষ্য
            <textarea rows={2} className={input} value={form.tomorrowTarget}
              onChange={(e) => set('tomorrowTarget', e.target.value)} />
          </label>
        </div>
        <label className="block text-xs text-gray-400">নোট
          <textarea rows={2} className={input} value={form.notes}
            onChange={(e) => set('notes', e.target.value)} />
        </label>

        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex gap-2">
          <button onClick={save}
            className="rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black">
            {editingId !== null ? 'আপডেট করুন' : 'সংরক্ষণ করুন'}
          </button>
          {editingId !== null && (
            <button onClick={() => { setForm(emptyForm()); setEditingId(null); setError('') }}
              className="rounded-lg border border-border px-4 py-2 text-sm">
              বাতিল
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="font-semibold">
          রেকর্ড ({filtered.length}/{all.length})
        </h3>

        <div className="grid gap-2 md:grid-cols-3">
          <input
            className={input}
            placeholder="সার্চ: বিষয়, টপিক, নোট..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select className={input} value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}>
            <option value="">সব পদ্ধতি</option>
            {methodFilterOptions.map((m) => <option key={m}>{m}</option>)}
          </select>
          <select className={input} value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}>
            <option value="newest">নতুন আগে</option>
            <option value="oldest">পুরনো আগে</option>
            <option value="longest">বেশি সময় আগে</option>
          </select>
        </div>
        {selectedDate && (
          <p className="text-xs text-neon">
            ফিল্টার: {selectedDate}{' '}
            <button className="underline" onClick={() => setSelectedDate(null)}>মুছুন</button>
          </p>
        )}

        {records === undefined && <p className="text-sm text-gray-400">লোড হচ্ছে...</p>}
        {records && all.length === 0 && (
          <p className="rounded-lg border border-border bg-panel p-4 text-sm text-gray-400">
            এখনো কোনো রেকর্ড নেই। উপরের ফর্ম দিয়ে প্রথমটি যোগ করুন, অথবা Routine Manager-এ কাজ সম্পন্ন করুন।
          </p>
        )}
        {records && all.length > 0 && filtered.length === 0 && (
          <p className="rounded-lg border border-border bg-panel p-4 text-sm text-gray-400">
            এই ফিল্টারে কোনো রেকর্ড মেলেনি।
          </p>
        )}
        {sorted.map((r) => (
          <div key={r.id}
            className="flex items-start justify-between gap-3 rounded-lg border border-border bg-panel p-3">
            <div className="min-w-0 text-sm">
              <p className="font-semibold">
                {r.date} · {r.subject}
                {r.topic && <span className="text-gray-400"> · {r.topic}</span>}
                {r.source === 'routine' && (
                  <span className="ml-2 rounded border border-neon/50 px-1.5 py-0.5 text-[11px] font-normal text-neon">
                    রুটিন
                  </span>
                )}
              </p>
              <p className="text-xs text-gray-400">
                {r.method} · প্রকৃত {fmtMinutes(r.actualMinutes)} / পরিকল্পিত{' '}
                {fmtMinutes(r.plannedMinutes)} · কঠিনতা {r.difficulty}/5
              </p>
              {r.source === 'routine' && r.actualMinutes === 0 && (
                <p className="text-xs text-warning">প্রকৃত সময় দেওয়া হয়নি, তাই পড়ার সময়ে গোনা হচ্ছে না।</p>
              )}
            </div>
            <div className="flex shrink-0 gap-2">
              <button onClick={() => startEdit(r)} aria-label="Edit"><Pencil size={16} /></button>
              <button onClick={() => remove(r)} aria-label="Delete" className="text-danger">
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}