import { useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Upload, Download } from 'lucide-react'
import { db, type Routine } from '../db/db'
import { readTextFile, parseTable, mapHeaders, parseTime, bnDigits } from '../lib/textImport'
import { parseDate } from '../lib/yt/normalize'
import { download } from '../lib/download'

const categories = ['Education', 'Cybersecurity', 'Freelancing', 'YouTube', 'Business', 'Personal']
const priorities: Routine['priority'][] = ['Low', 'Medium', 'High']
const repeats: Routine['repeat'][] = ['Daily', 'Weekly', 'Custom']
const PRI_BN: Record<string, Routine['priority']> = { 'উচ্চ': 'High', 'মাঝারি': 'Medium', 'নিম্ন': 'Low' }
const REP_BN: Record<string, Routine['repeat']> = { 'দৈনিক': 'Daily', 'সাপ্তাহিক': 'Weekly', 'কাস্টম': 'Custom' }

const ALIASES: Record<string, string[]> = {
  name: ['name', 'task', 'task name', 'activity', 'কাজ', 'কাজের নাম'],
  group: ['routine_name', 'routine name', 'routine', 'group', 'রুটিন', 'রুটিনের নাম'],
  category: ['category', 'ক্যাটাগরি'],
  start: ['start', 'start time', 'from', 'শুরু', 'শুরুর সময়'],
  end: ['end', 'end time', 'to', 'শেষ', 'শেষ সময়'],
  time: ['time', 'সময়'],
  priority: ['priority', 'অগ্রাধিকার'],
  repeat: ['repeat', 'frequency', 'পুনরাবৃত্তি'],
  minutes: ['planned_minutes', 'planned minutes', 'minutes', 'duration', 'পরিকল্পিত মিনিট'],
  startDate: ['start_date', 'start date', 'date', 'শুরুর তারিখ', 'তারিখ'],
  endDate: ['end_date', 'end date', 'শেষ তারিখ'],
  notes: ['notes', 'note', 'description', 'নোট'],
}

const SIDE = String.raw`\d{1,2}(?:[:.]\d{2}\s*(?:am|pm)?|\s*(?:am|pm))`
const RANGE = new RegExp(`(${SIDE})\\s*(?:-|–|—|to|থেকে)\\s*(${SIDE})`, 'i')
const SPLIT = /\s*(?:-|–|—|to|থেকে)\s*/i

const pick = <T extends string>(list: readonly T[], bn: Record<string, T>, raw: string): T | undefined => {
  const s = raw.trim().toLowerCase()
  return list.find((x) => x.toLowerCase() === s) ?? bn[raw.trim()]
}
const pickCat = (raw: string) => categories.find((c) => c.toLowerCase() === raw.trim().toLowerCase())

const pad = (n: number) => String(n).padStart(2, '0')
const addMin = (t: string, min: number): string | undefined => {
  const [h, m] = t.split(':').map(Number)
  const total = h * 60 + m + min
  return total > 1439 ? undefined : `${pad(Math.floor(total / 60))}:${pad(total % 60)}`
}

interface Fields {
  name: string; group: string; start: string; end: string; cat: string; pri: string
  rep: string; minutes: string; startDate: string; endDate: string; notes: string
}
const blank = (): Fields => ({
  name: '', group: '', start: '', end: '', cat: '', pri: '', rep: '',
  minutes: '', startDate: '', endDate: '', notes: '',
})

interface Draft {
  line: number; name: string; group: string; start: string; end: string
  category?: string; priority?: Routine['priority']; repeat?: Routine['repeat']
  minutes?: number; startDate?: string; endDate?: string; notes?: string
  ignored: string[]
}
interface Bad { line: number; text: string; reason: string }

function parse(text: string) {
  const drafts: Draft[] = []
  const bad: Bad[] = []

  const add = (line: number, label: string, f: Fields, ignored: string[], freeCat: boolean) => {
    const fail = (reason: string) => { bad.push({ line, text: label, reason }) }
    const name = f.name.trim()
    const group = f.group.trim()
    if (!name) return fail('কাজের নাম নেই')
    if (name.length > 120 || group.length > 120) return fail('নাম ১২০ অক্ষরের বেশি')

    const mm = bnDigits(f.minutes).trim()
    let minutes: number | undefined
    if (mm) {
      if (!/^\d{1,4}$/.test(mm) || Number(mm) < 1 || Number(mm) > 1440) {
        return fail(`মিনিট ১–১৪৪০ এর সংখ্যা হতে হবে ("${mm}")`)
      }
      minutes = Number(mm)
    }

    const sTxt = f.start.trim()
    const eTxt = f.end.trim()
    let start = ''
    let end = ''
    if (sTxt) {
      const s = parseTime(sTxt)
      if (!s) return fail(`শুরুর সময় পড়া যায়নি ("${sTxt}")`)
      let e: string | undefined
      if (eTxt) {
        e = parseTime(eTxt)
        if (!e) return fail(`শেষ সময় পড়া যায়নি ("${eTxt}")`)
      } else if (minutes !== undefined) {
        e = addMin(s, minutes)
        if (!e) return fail('শুরু + মিনিট রাত ১২টা পেরিয়ে যায়')
      } else {
        return fail('শুরুর সময় আছে কিন্তু শেষ সময় বা মিনিট নেই')
      }
      if (e <= s) return fail('শেষ সময় শুরুর পরে হতে হবে')
      start = s
      end = e
    } else if (eTxt) {
      return fail('শেষ সময় আছে কিন্তু শুরুর সময় নেই')
    }

    let startDate: string | undefined
    let endDate: string | undefined
    if (f.startDate.trim()) {
      startDate = parseDate(f.startDate)
      if (!startDate) return fail(`শুরুর তারিখ পড়া যায়নি বা অস্পষ্ট ("${f.startDate}"), YYYY-MM-DD লিখুন`)
    }
    if (f.endDate.trim()) {
      endDate = parseDate(f.endDate)
      if (!endDate) return fail(`শেষ তারিখ পড়া যায়নি বা অস্পষ্ট ("${f.endDate}"), YYYY-MM-DD লিখুন`)
    }
    if (startDate && endDate && endDate < startDate) return fail('শেষ তারিখ শুরুর আগে হতে পারে না')

    const notes = f.notes.trim()
    if (notes.length > 500) return fail('নোট ৫০০ অক্ষরের বেশি')

    const rawCat = f.cat.trim()
    let category: string | undefined
    if (rawCat) {
      category = pickCat(rawCat) ?? (freeCat && rawCat.length <= 40 ? rawCat : undefined)
      if (!category) ignored.push(`ক্যাটাগরি "${rawCat}"`)
    }
    const priority = f.pri ? pick(priorities, PRI_BN, f.pri) : undefined
    const repeat = f.rep ? pick(repeats, REP_BN, f.rep) : undefined
    if (f.pri && !priority) ignored.push(`অগ্রাধিকার "${f.pri}"`)
    if (f.rep && !repeat) ignored.push(`পুনরাবৃত্তি "${f.rep}"`)

    drafts.push({
      line, name, group, start, end, category, priority, repeat, minutes,
      startDate, endDate, notes: notes || undefined, ignored,
    })
  }

  const rows = parseTable(text)
  const idx = rows.length ? mapHeaders(rows[0], ALIASES) : {}
  const tableMode = idx.name !== undefined && Object.keys(idx).length >= 2

  if (tableMode) {
    const used = new Set(Object.values(idx))
    const unrecognized = rows[0].filter((h, i) => h && !used.has(i))
    rows.slice(1).forEach((r, i) => {
      if (r.every((c) => c === '')) return
      const g = (k: string) => (idx[k] === undefined ? '' : (r[idx[k]] ?? '').trim())
      let start = g('start')
      let end = g('end')
      if (idx.start === undefined && idx.time !== undefined) {
        const [a, b = ''] = bnDigits(g('time')).split(SPLIT)
        start = a
        end = b
      }
      add(i + 2, r.join(', '), {
        name: g('name'), group: g('group'), start, end, cat: g('category'), pri: g('priority'),
        rep: g('repeat'), minutes: g('minutes'), startDate: g('startDate'), endDate: g('endDate'),
        notes: g('notes'),
      }, [], true)
    })
    return { drafts, bad, mode: 'CSV (হেডারসহ)', unrecognized }
  }

  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim()
    if (!line || line.startsWith('#') || line.startsWith('//')) return
    const m = RANGE.exec(bnDigits(line))
    if (!m) { bad.push({ line: i + 1, text: line, reason: 'সময় পাওয়া যায়নি (যেমন 06:00-07:00)' }); return }
    const rest = `${line.slice(0, m.index)} ${line.slice(m.index + m[0].length)}`
      .trim().replace(/^[\s|,:\-–—]+|[\s|,:\-–—]+$/g, '')
    const parts = rest.split('|').map((p) => p.trim()).filter(Boolean)
    const f = blank()
    f.name = parts[0] ?? ''
    f.start = m[1]
    f.end = m[2]
    const ignored: string[] = []
    parts.slice(1).forEach((p) => {
      if (!f.cat && pickCat(p)) f.cat = p
      else if (!f.pri && pick(priorities, PRI_BN, p)) f.pri = p
      else if (!f.rep && pick(repeats, REP_BN, p)) f.rep = p
      else ignored.push(`"${p}"`)
    })
    add(i + 1, line, f, ignored, false)
  })
  return { drafts, bad, mode: 'টেক্সট (প্রতি লাইনে একটি কাজ)', unrecognized: [] as string[] }
}

const input =
  'rounded-lg border border-border bg-bg px-2 py-1.5 text-sm outline-none focus:border-neon'

export default function RoutineImport() {
  const fileRef = useRef<HTMLInputElement>(null)
  const existing = useLiveQuery(() => db.routines.toArray(), [])
  const [fileName, setFileName] = useState('')
  const [text, setText] = useState('')
  const [dCat, setDCat] = useState(categories[0])
  const [dPri, setDPri] = useState<Routine['priority']>('Medium')
  const [dRep, setDRep] = useState<Routine['repeat']>('Daily')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [open, setOpen] = useState(false)

  const parsed = useMemo(() => (text ? parse(text) : null), [text])

  const rows = useMemo(() => {
    if (!parsed) return []
    const seen = new Set((existing ?? []).map((r) =>
      [r.group ?? '', r.name.trim(), r.startTime, r.endTime, r.repeat].join('|').toLowerCase()))
    return parsed.drafts.map((d) => {
      const f = {
        name: d.name, startTime: d.start, endTime: d.end,
        category: d.category ?? dCat, priority: d.priority ?? dPri, repeat: d.repeat ?? dRep,
      }
      const key = [d.group, f.name, f.startTime, f.endTime, f.repeat].join('|').toLowerCase()
      const dup = seen.has(key)
      seen.add(key)
      return { d, f, dup }
    })
  }, [parsed, existing, dCat, dPri, dRep])

  const fresh = rows.filter((r) => !r.dup)

  async function onFile(file?: File) {
    if (!file) return
    setMsg(''); setErr('')
    try {
      setText(await readTextFile(file))
      setFileName(file.name)
    } catch (e) {
      setText(''); setFileName('')
      setErr(e instanceof Error ? e.message : 'ফাইল পড়া যায়নি')
    }
    if (fileRef.current) fileRef.current.value = ''
  }

  async function save() {
    try {
      const docs = fresh.map(({ d, f }) => {
        const doc: Omit<Routine, 'id'> = {
          name: f.name, category: f.category, startTime: f.startTime, endTime: f.endTime,
          priority: f.priority, repeat: f.repeat, done: false,
        }
        if (d.group) doc.group = d.group
        if (d.minutes !== undefined) doc.plannedMinutes = d.minutes
        if (d.startDate) doc.startDate = d.startDate
        if (d.endDate) doc.endDate = d.endDate
        if (d.notes) doc.notes = d.notes
        return doc
      })
      await db.routines.bulkAdd(docs)
      setMsg(`${fresh.length}টি রুটিন যোগ হয়েছে। ${rows.length - fresh.length}টি আগে থেকেই ছিল, বাদ গেছে।`)
      setText(''); setFileName('')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'সংরক্ষণ ব্যর্থ')
    }
  }

  function sample() {
    const csv =
      '\uFEFFroutine_name,task,category,priority,frequency,planned_minutes,start_date,start_time,notes\r\n' +
      'উদাহরণ রুটিন,উদাহরণ কাজ,Education,High,Daily,60,2026-12-03,,\r\n'
    download('routine-template.csv', csv, 'text/csv;charset=utf-8')
  }

  const usedDefault = rows.some((r) => !r.d.category || !r.d.priority || !r.d.repeat)
  const noTime = rows.filter((r) => !r.f.startTime).length

  return (
    <div className="space-y-3 rounded-lg border border-border bg-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">ফাইল থেকে রুটিন আমদানি (CSV / টেক্সট)</h3>
        <button className="text-xs text-neon underline" onClick={() => setOpen(!open)}>
          {open ? 'ফরম্যাট লুকান' : 'ফরম্যাট দেখুন'}
        </button>
      </div>

      {open && (
        <div className="space-y-1 text-xs text-gray-400">
          <p><b>CSV:</b> হেডার সারি লাগবে। শুধু কাজের নাম দরকার (task বা name বা কাজ)। বাকি সব ঐচ্ছিক:</p>
          <p>routine_name (গ্রুপ), category, priority, frequency (বা repeat), planned_minutes, start_date, end_date, start_time, end_time, notes।</p>
          <p>দিনের সময় (start_time/end_time) না থাকলে ফাঁকা থাকে, আমি বানাই না। start_time ও planned_minutes থাকলে শেষের সময় হিসাব হয়।</p>
          <p><b>টেক্সট:</b> প্রতি লাইনে একটি কাজ, সময়সহ। যেমন <code>06:00-07:30 | Morning study | Education | High | Daily</code>। <code>#</code> দিয়ে শুরু লাইন বাদ যায়।</p>
          <p>ফাইল UTF-8 হতে হবে। ক্যাটাগরি যা লিখবেন তাই থাকবে। "done" কলাম থাকলেও সব নতুন রুটিন অসম্পন্ন থাকে।</p>
          <button className="mt-1 flex items-center gap-1 text-neon underline" onClick={sample}>
            <Download size={12} /> টেমপ্লেট CSV নামান
          </button>
        </div>
      )}

      <button onClick={() => fileRef.current?.click()}
        className="flex items-center gap-2 rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black">
        <Upload size={16} /> ফাইল বাছুন
      </button>
      <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,.text" className="hidden"
        onChange={(e) => onFile(e.target.files?.[0])} />

      {msg && <p className="text-sm text-emerald">{msg}</p>}
      {err && <p className="text-sm text-danger">{err}</p>}

      {parsed && (
        <div className="space-y-3">
          <p className="text-xs text-gray-400">
            ফাইল: <b>{fileName}</b> · পড়া হয়েছে: {parsed.mode} · বৈধ {rows.length}টি
            ({fresh.length}টি নতুন, {rows.length - fresh.length}টি আগে আছে) · বাদ {parsed.bad.length}টি
          </p>
          {parsed.unrecognized.length > 0 && (
            <p className="text-xs text-gray-500">
              অচেনা কলাম (সংরক্ষণ হবে না): {parsed.unrecognized.join(', ')}
            </p>
          )}
          {noTime > 0 && (
            <p className="text-xs text-gray-400">
              {noTime}টি রুটিনে দিনের সময় নেই। ফাইলে না থাকায় ফাঁকা থাকবে, পরে কার্ড থেকে সময় দিতে পারবেন।
            </p>
          )}

          {usedDefault && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-bg/40 p-3 text-xs text-gray-400">
              ফাইলে যেখানে নেই, সেখানে এগুলো বসবে (প্রিভিউতে "ডিফল্ট" লেখা থাকবে):
              <select className={input} value={dCat} onChange={(e) => setDCat(e.target.value)}>
                {categories.map((c) => <option key={c}>{c}</option>)}
              </select>
              <select className={input} value={dPri} onChange={(e) => setDPri(e.target.value as Routine['priority'])}>
                {priorities.map((c) => <option key={c}>{c}</option>)}
              </select>
              <select className={input} value={dRep} onChange={(e) => setDRep(e.target.value as Routine['repeat'])}>
                {repeats.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
          )}

          {rows.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-gray-400">
                  <tr>{['লাইন', 'সময়', 'কাজ', 'ক্যাটাগরি', 'অগ্রাধিকার', 'পুনরাবৃত্তি', ''].map((h) => <th key={h} className="p-2">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.d.line} className={`border-t border-border ${r.dup ? 'opacity-50' : ''}`}>
                      <td className="p-2">{r.d.line}</td>
                      <td className="p-2">
                        {r.f.startTime ? `${r.f.startTime}–${r.f.endTime}` : <span className="text-gray-500">সময় নেই</span>}
                        {r.d.minutes !== undefined && <span className="block text-[11px] text-gray-500">{r.d.minutes} মিনিট</span>}
                      </td>
                      <td className="p-2">
                        {r.d.group && <span className="block text-[11px] text-gray-500">{r.d.group}</span>}
                        {r.f.name}
                        {r.d.startDate && <span className="block text-[11px] text-gray-500">শুরু: {r.d.startDate}{r.d.endDate ? ` → ${r.d.endDate}` : ''}</span>}
                        {r.d.ignored.length > 0 && <span className="block text-[11px] text-gray-500">অচেনা বাদ: {r.d.ignored.join(', ')}</span>}
                      </td>
                      <td className="p-2">{r.f.category}{!r.d.category && <span className="text-gray-500"> (ডিফল্ট)</span>}</td>
                      <td className="p-2">{r.f.priority}{!r.d.priority && <span className="text-gray-500"> (ডিফল্ট)</span>}</td>
                      <td className="p-2">{r.f.repeat}{!r.d.repeat && <span className="text-gray-500"> (ডিফল্ট)</span>}</td>
                      <td className="p-2">{r.dup ? <span className="text-gray-400">আগে আছে, বাদ</span> : <span className="text-emerald">নতুন</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {parsed.bad.length > 0 && (
            <div className="rounded-lg border border-danger/50 bg-danger/10 p-3 text-xs">
              <p className="mb-1 font-semibold text-danger">যে লাইনগুলো বাদ গেছে (ঠিক করে আবার দিতে পারেন):</p>
              {parsed.bad.slice(0, 15).map((b) => (
                <p key={`${b.line}-${b.reason}`} className="text-gray-300">লাইন {b.line}: {b.reason} — <span className="text-gray-500">{b.text.slice(0, 70)}</span></p>
              ))}
              {parsed.bad.length > 15 && <p className="text-gray-500">...আরও {parsed.bad.length - 15}টি</p>}
            </div>
          )}

          <div className="flex gap-2">
            <button onClick={save} disabled={fresh.length === 0}
              className="rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black disabled:opacity-40">
              নিশ্চিত করে যোগ করুন ({fresh.length}টি)
            </button>
            <button onClick={() => { setText(''); setFileName('') }}
              className="rounded-lg border border-border px-4 py-2 text-sm">বাতিল</button>
          </div>
        </div>
      )}
    </div>
  )
}