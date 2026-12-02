import { useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Upload, Download } from 'lucide-react'
import { db, type Routine } from '../db/db'
import { readTextFile, parseTable, mapHeaders, parseTime, bnDigits } from '../lib/textImport'
import { download } from '../lib/download'

const categories = ['Education', 'Cybersecurity', 'Freelancing', 'YouTube', 'Business', 'Personal']
const priorities: Routine['priority'][] = ['Low', 'Medium', 'High']
const repeats: Routine['repeat'][] = ['Daily', 'Weekly', 'Custom']
const PRI_BN: Record<string, Routine['priority']> = { 'উচ্চ': 'High', 'মাঝারি': 'Medium', 'নিম্ন': 'Low' }
const REP_BN: Record<string, Routine['repeat']> = { 'দৈনিক': 'Daily', 'সাপ্তাহিক': 'Weekly', 'কাস্টম': 'Custom' }

const ALIASES: Record<string, string[]> = {
  name: ['name', 'task', 'task name', 'activity', 'কাজ', 'কাজের নাম'],
  category: ['category', 'ক্যাটাগরি'],
  start: ['start', 'start time', 'from', 'শুরু', 'শুরুর সময়'],
  end: ['end', 'end time', 'to', 'শেষ', 'শেষ সময়'],
  time: ['time', 'সময়'],
  priority: ['priority', 'অগ্রাধিকার'],
  repeat: ['repeat', 'frequency', 'পুনরাবৃত্তি'],
}

const SIDE = String.raw`\d{1,2}(?:[:.]\d{2}\s*(?:am|pm)?|\s*(?:am|pm))`
const RANGE = new RegExp(`(${SIDE})\\s*(?:-|–|—|to|থেকে)\\s*(${SIDE})`, 'i')
const SPLIT = /\s*(?:-|–|—|to|থেকে)\s*/i

const pick = <T extends string>(list: readonly T[], bn: Record<string, T>, raw: string): T | undefined => {
  const s = raw.trim().toLowerCase()
  return list.find((x) => x.toLowerCase() === s) ?? bn[raw.trim()]
}
const pickCat = (raw: string) => categories.find((c) => c.toLowerCase() === raw.trim().toLowerCase())

interface Draft {
  line: number; name: string; start: string; end: string
  category?: string; priority?: Routine['priority']; repeat?: Routine['repeat']
  ignored: string[]
}
interface Bad { line: number; text: string; reason: string }

function parse(text: string) {
  const drafts: Draft[] = []
  const bad: Bad[] = []

  const add = (line: number, label: string, name: string, sRaw: string, eRaw: string,
    cat: string, pri: string, rep: string, ignored: string[]) => {
    const n = name.trim()
    if (!n) { bad.push({ line, text: label, reason: 'কাজের নাম নেই' }); return }
    if (n.length > 120) { bad.push({ line, text: label, reason: 'নাম ১২০ অক্ষরের বেশি' }); return }
    const start = parseTime(sRaw)
    const end = parseTime(eRaw)
    if (!start || !end) { bad.push({ line, text: label, reason: 'সময় পড়া যায়নি (যেমন 06:00 বা 6:30 PM)' }); return }
    if (end <= start) { bad.push({ line, text: label, reason: 'শেষ সময় শুরুর পরে হতে হবে' }); return }
    const category = cat ? pickCat(cat) : undefined
    const priority = pri ? pick(priorities, PRI_BN, pri) : undefined
    const repeat = rep ? pick(repeats, REP_BN, rep) : undefined
    if (cat && !category) ignored.push(`ক্যাটাগরি "${cat}"`)
    if (pri && !priority) ignored.push(`অগ্রাধিকার "${pri}"`)
    if (rep && !repeat) ignored.push(`পুনরাবৃত্তি "${rep}"`)
    drafts.push({ line, name: n, start, end, category, priority, repeat, ignored })
  }

  const rows = parseTable(text)
  const idx = rows.length ? mapHeaders(rows[0], ALIASES) : {}
  const tableMode = idx.name !== undefined && (idx.start !== undefined || idx.time !== undefined)

  if (tableMode) {
    rows.slice(1).forEach((r, i) => {
      if (r.every((c) => c === '')) return
      const get = (k: string) => (idx[k] === undefined ? '' : r[idx[k]] ?? '')
      let s = get('start'), e = get('end')
      if (idx.start === undefined) [s, e = ''] = bnDigits(get('time')).split(SPLIT)
      add(i + 2, r.join(', '), get('name'), s, e, get('category'), get('priority'), get('repeat'), [])
    })
    return { drafts, bad, mode: 'CSV (হেডারসহ)' }
  }

  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim()
    if (!line || line.startsWith('#') || line.startsWith('//')) return
    const m = RANGE.exec(bnDigits(line))
    if (!m) { bad.push({ line: i + 1, text: line, reason: 'সময় পাওয়া যায়নি (যেমন 06:00-07:00)' }); return }
    const rest = `${line.slice(0, m.index)} ${line.slice(m.index + m[0].length)}`
      .trim().replace(/^[\s|,:\-–—]+|[\s|,:\-–—]+$/g, '')
    const parts = rest.split('|').map((p) => p.trim()).filter(Boolean)
    let cat = '', pri = '', rep = ''
    const ignored: string[] = []
    parts.slice(1).forEach((p) => {
      if (!cat && pickCat(p)) cat = p
      else if (!pri && pick(priorities, PRI_BN, p)) pri = p
      else if (!rep && pick(repeats, REP_BN, p)) rep = p
      else ignored.push(`"${p}"`)
    })
    add(i + 1, line, parts[0] ?? '', m[1], m[2], cat, pri, rep, ignored)
  })
  return { drafts, bad, mode: 'টেক্সট (প্রতি লাইনে একটি কাজ)' }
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
      `${r.name.trim().toLowerCase()}|${r.startTime}|${r.endTime}|${r.repeat}`))
    return parsed.drafts.map((d) => {
      const f = {
        name: d.name, startTime: d.start, endTime: d.end,
        category: d.category ?? dCat, priority: d.priority ?? dPri, repeat: d.repeat ?? dRep,
      }
      const key = `${f.name.toLowerCase()}|${f.startTime}|${f.endTime}|${f.repeat}`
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
      await db.routines.bulkAdd(fresh.map((r) => ({ ...r.f, done: false })))
      setMsg(`${fresh.length}টি রুটিন যোগ হয়েছে। ${rows.length - fresh.length}টি আগে থেকেই ছিল, বাদ গেছে।`)
      setText(''); setFileName('')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'সংরক্ষণ ব্যর্থ')
    }
  }

  function sample() {
    const csv = '\uFEFFname,category,start,end,priority,repeat\r\nMorning study,Education,06:00,07:30,High,Daily\r\n'
    download('routine-sample.csv', csv, 'text/csv;charset=utf-8')
  }

  const usedDefault = rows.some((r) => !r.d.category || !r.d.priority || !r.d.repeat)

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
          <p><b>CSV:</b> হেডার সারি লাগবে। কলাম: name (বা কাজ), start (বা শুরু), end (বা শেষ); ঐচ্ছিক: category, priority, repeat। অথবা name ও time (06:00-07:00)।</p>
          <p><b>টেক্সট:</b> প্রতি লাইনে একটি কাজ। যেমন <code>06:00-07:30 | Morning study | Education | High | Daily</code> বা শুধু <code>18:00-19:00 ফজরের নামাজ</code>। <code>#</code> দিয়ে শুরু লাইন বাদ যায়।</p>
          <p>ফাইল UTF-8 হতে হবে। "done" কলাম থাকলেও সব নতুন রুটিন অসম্পন্ন থাকে।</p>
          <button className="mt-1 flex items-center gap-1 text-neon underline" onClick={sample}>
            <Download size={12} /> নমুনা CSV নামান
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
                      <td className="p-2">{r.f.startTime}–{r.f.endTime}</td>
                      <td className="p-2">
                        {r.f.name}
                        {r.d.ignored.length > 0 && <span className="block text-[10px] text-gray-500">অচেনা বাদ: {r.d.ignored.join(', ')}</span>}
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