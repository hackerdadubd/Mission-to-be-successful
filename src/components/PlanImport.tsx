import { useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Upload, Download } from 'lucide-react'
import { db } from '../db/db'
import { readTextFile, parseTable, mapHeaders, bnDigits } from '../lib/textImport'
import { statuses, type Plan, type PlanKey, type MarkRow } from '../lib/planTypes'
import { todayStr } from '../lib/dates'
import { download } from '../lib/download'

const ALIAS: Record<string, string[]> = {
  plan: ['plan', 'প্ল্যান', 'পরিকল্পনা'],
  section: ['section', 'part', 'অংশ'],
  subject: ['subject', 'বিষয়'],
  marks: ['marks', 'mark', 'নম্বর', 'মার্কস'],
  status: ['status', 'অবস্থা'],
  target: ['target', 'unit', 'লক্ষ্য', 'ইউনিট'],
  preferred: ['preferred', 'preferred subject', 'পছন্দের বিষয়', 'পছন্দ'],
  notes: ['notes', 'note', 'নোট'],
}
const FIELD_LABEL = { status: 'অবস্থা', target: 'লক্ষ্য/ইউনিট', preferred: 'পছন্দের বিষয়' } as const
const MAX_NOTE = 5000

interface Op { plan: PlanKey; label: string; state: 'new' | 'update' | 'skip'; apply: (p: Plan) => Plan }

const planOf = (raw: string): PlanKey | undefined => {
  const m = /^(?:plan\s*)?([a-d])(?![a-z])/i.exec(raw.trim())
  return m ? (m[1].toUpperCase() as PlanKey) : undefined
}

function marksLine(line: string): MarkRow | null {
  const s = bnDigits(line).trim()
  const isNum = (x: string) => /^\d+(\.\d+)?$/.test(x.trim())
  const parts = s.split(/\s*[|\t]\s*/)
  if (parts.length === 3 && isNum(parts[2])) return { section: parts[0], subject: parts[1], marks: Number(parts[2]) }
  if (parts.length === 2 && isNum(parts[1])) return { section: '', subject: parts[0], marks: Number(parts[1]) }
  const m = /^(.+?)[\s:=\-–]+(\d+(?:\.\d+)?)$/.exec(s)
  if (parts.length === 1 && m) return { section: '', subject: m[1].trim(), marks: Number(m[2]) }
  return null
}

function build(text: string, fileName: string, plans: Plan[], target: PlanKey | '', asNotes: boolean) {
  const ops: Op[] = []
  const errors: string[] = []
  const sim = new Map<PlanKey, Plan>(plans.map((p) => [p.plan, p]))

  const add = (key: PlanKey, make: (cur: Plan) => Omit<Op, 'plan'> | string) => {
    const cur = sim.get(key)
    if (!cur) { errors.push(`Plan ${key} ডেটাবেসে নেই (Education Plans পেজ একবার খুলুন)`); return }
    const r = make(cur)
    if (typeof r === 'string') { errors.push(r); return }
    ops.push({ plan: key, ...r })
    if (r.state !== 'skip') sim.set(key, r.apply(cur))
  }

  const addMarks = (key: PlanKey, section: string, subject: string, marks: number, ref: string) => {
    const sec = section.trim(), sub = subject.trim()
    if (!sub) { errors.push(`${ref}: বিষয়ের নাম নেই`); return }
    if (!(marks >= 0 && marks <= 1000)) { errors.push(`${ref}: নম্বর ০–১০০০ এর মধ্যে হতে হবে`); return }
    if (key !== 'A' && key !== 'B') { errors.push(`${ref}: Plan ${key}-তে নম্বর তালিকা নেই (শুধু A ও B)`); return }
    const same = (r: MarkRow) =>
      r.section.trim().toLowerCase() === sec.toLowerCase() && r.subject.trim().toLowerCase() === sub.toLowerCase()
    add(key, (cur) => {
      const old = cur.marks.find(same)
      const state: Op['state'] = !old ? 'new' : old.marks === marks ? 'skip' : 'update'
      return {
        label: `${sec ? `${sec} / ` : ''}${sub} → ${marks}${state === 'update' && old ? ` (আগে ${old.marks})` : ''}`,
        state,
        apply: (p) => {
          const arr = [...p.marks]
          const i = arr.findIndex(same)
          if (i >= 0) arr[i] = { ...arr[i], marks }
          else arr.push({ section: sec, subject: sub, marks })
          return { ...p, marks: arr }
        },
      }
    })
  }

  const addField = (key: PlanKey, field: keyof typeof FIELD_LABEL, value: string, ref: string) => {
    const v = value.trim()
    if (!v) return
    if (field === 'status' && !statuses.includes(v)) {
      errors.push(`${ref}: অবস্থা "${v}" তালিকায় নেই (${statuses.join(', ')})`)
      return
    }
    add(key, (cur) => {
      const old = cur[field]
      const state: Op['state'] = old === v ? 'skip' : old ? 'update' : 'new'
      return {
        label: `${FIELD_LABEL[field]}: ${v}${state === 'update' ? ` (আগে "${old}")` : ''}`,
        state,
        apply: (p) => ({ ...p, [field]: v }) as Plan,
      }
    })
  }

  const addNote = (key: PlanKey, body: string, marker: string) => {
    const t = body.trim()
    if (!t) return
    if (t.length > MAX_NOTE) { errors.push(`নোট ${MAX_NOTE} অক্ষরের বেশি বড়, ছোট করে দিন`); return }
    add(key, (cur) => ({
      label: `নোটে যোগ: ${t.length > 90 ? `${t.slice(0, 90)}…` : t}`,
      state: cur.notes.includes(marker.trim()) ? 'skip' : 'new',
      apply: (p) => ({ ...p, notes: p.notes ? `${p.notes}\n${t}` : t }),
    }))
  }

  const needTarget = (): PlanKey | null => {
    if (!target) { errors.push('আগে উপরে প্ল্যান বাছুন (ফাইলে প্ল্যান উল্লেখ নেই)'); return null }
    return target
  }

  const rows = parseTable(text)
  const idx = rows.length ? mapHeaders(rows[0], ALIAS) : {}
  const hasField = ['status', 'target', 'preferred', 'notes'].some((k) => idx[k] !== undefined)

  if (idx.subject !== undefined && idx.marks !== undefined) {
    rows.slice(1).forEach((r, i) => {
      if (r.every((c) => c === '')) return
      const ref = `সারি ${i + 2}`
      const key = idx.plan !== undefined ? planOf(r[idx.plan] ?? '') : target || undefined
      if (!key) { errors.push(`${ref}: প্ল্যান পাওয়া যায়নি (A/B/C/D), বা উপরে প্ল্যান বাছুন`); return }
      const m = bnDigits(r[idx.marks] ?? '').trim()
      if (!/^\d+(\.\d+)?$/.test(m)) { errors.push(`${ref}: নম্বর সংখ্যা নয় ("${m}")`); return }
      addMarks(key, idx.section !== undefined ? r[idx.section] ?? '' : '', r[idx.subject] ?? '', Number(m), ref)
    })
    return { ops, errors, mode: 'নম্বর তালিকা (CSV)' }
  }

  if (idx.plan !== undefined && hasField) {
    rows.slice(1).forEach((r, i) => {
      if (r.every((c) => c === '')) return
      const ref = `সারি ${i + 2}`
      const key = planOf(r[idx.plan] ?? '')
      if (!key) { errors.push(`${ref}: প্ল্যান পাওয়া যায়নি (A/B/C/D)`); return }
      const get = (k: string) => (idx[k] === undefined ? '' : r[idx[k]] ?? '')
      addField(key, 'status', get('status'), ref)
      addField(key, 'target', get('target'), ref)
      addField(key, 'preferred', get('preferred'), ref)
      addNote(key, get('notes'), get('notes'))
    })
    return { ops, errors, mode: 'প্ল্যান তথ্য (CSV)' }
  }

  const lines = text.split(/\r?\n/).map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && !l.startsWith('//'))
  const parsed = lines.map(marksLine)
  if (!asNotes && lines.length > 0 && parsed.every((x) => x !== null)) {
    const key = needTarget()
    if (key) parsed.forEach((m, i) => m && addMarks(key, m.section, m.subject, m.marks, `লাইন ${i + 1}`))
    return { ops, errors, mode: 'নম্বর তালিকা (টেক্সট)' }
  }
  const key = needTarget()
  if (key) addNote(key, `[${fileName} · ${todayStr()}]\n${text.trim()}`, text.trim())
  return { ops, errors, mode: 'নোট (টেক্সট)' }
}

const input =
  'rounded-lg border border-border bg-bg px-2 py-1.5 text-sm outline-none focus:border-neon'

export default function PlanImport() {
  const fileRef = useRef<HTMLInputElement>(null)
  const rows = useLiveQuery(() => db.educationPlans.toArray(), [])
  const [fileName, setFileName] = useState('')
  const [text, setText] = useState('')
  const [target, setTarget] = useState<PlanKey | ''>('')
  const [asNotes, setAsNotes] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [open, setOpen] = useState(false)

  const plans = (rows ?? []) as unknown as Plan[]
  const result = useMemo(
    () => (text ? build(text, fileName, plans, target, asNotes) : null),
    [text, fileName, plans, target, asNotes],
  )
  const todo = result ? result.ops.filter((o) => o.state !== 'skip') : []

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
      await db.transaction('rw', db.educationPlans, async () => {
        const all = (await db.educationPlans.toArray()) as unknown as Plan[]
        for (const key of new Set(todo.map((o) => o.plan))) {
          let doc = all.find((p) => p.plan === key)
          if (!doc) continue
          for (const o of todo.filter((x) => x.plan === key)) doc = o.apply(doc)
          await db.educationPlans.put(doc)
        }
      })
      setMsg(`${todo.length}টি পরিবর্তন প্রয়োগ হয়েছে।`)
      setText(''); setFileName('')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'সংরক্ষণ ব্যর্থ')
    }
  }

  function sample() {
    const csv = '\uFEFFplan,section,subject,marks\r\nA,MCQ,English,25\r\n'
    download('plan-marks-sample.csv', csv, 'text/csv;charset=utf-8')
  }

  return (
    <div className="space-y-3 rounded-lg border border-border bg-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">ফাইল থেকে আমদানি (CSV / টেক্সট)</h3>
        <button className="text-xs text-neon underline" onClick={() => setOpen(!open)}>
          {open ? 'ফরম্যাট লুকান' : 'ফরম্যাট দেখুন'}
        </button>
      </div>

      {open && (
        <div className="space-y-1 text-xs text-gray-400">
          <p><b>নম্বর CSV:</b> কলাম plan (A/B), section, subject, marks। plan না থাকলে নিচে প্ল্যান বাছুন।</p>
          <p><b>প্ল্যান তথ্য CSV:</b> কলাম plan ও যেকোনো: status, target, preferred, notes। status অবশ্যই তালিকার একটি: {statuses.join(', ')}।</p>
          <p><b>টেক্সট:</b> সব লাইন <code>English: 25</code> বা <code>MCQ | Bangla | 20</code> ধরনের হলে নম্বর তালিকা, নইলে পুরো লেখা নোট হিসেবে যোগ হয় (আগের নোট মুছে না)।</p>
          <p>বাংলা কলাম-নামও চলে (প্ল্যান, বিষয়, নম্বর, অবস্থা, নোট)। ফাইল UTF-8 হতে হবে। নম্বর শুধু Plan A ও B-তে।</p>
          <button className="mt-1 flex items-center gap-1 text-neon underline" onClick={sample}>
            <Download size={12} /> নমুনা CSV নামান
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button onClick={() => fileRef.current?.click()}
          className="flex items-center gap-2 rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black">
          <Upload size={16} /> ফাইল বাছুন
        </button>
        <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,.text,.md" className="hidden"
          onChange={(e) => onFile(e.target.files?.[0])} />
        <label className="flex items-center gap-2 text-xs text-gray-400">
          ফাইলে প্ল্যান না থাকলে কোন প্ল্যানে?
          <select className={input} value={target} onChange={(e) => setTarget(e.target.value as PlanKey | '')}>
            <option value="">— বাছুন —</option>
            {(['A', 'B', 'C', 'D'] as PlanKey[]).map((k) => <option key={k} value={k}>Plan {k}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-1 text-xs text-gray-400">
          <input type="checkbox" checked={asNotes} onChange={(e) => setAsNotes(e.target.checked)} />
          টেক্সট ফাইল নোট হিসেবে নিন
        </label>
      </div>

      {msg && <p className="text-sm text-emerald">{msg}</p>}
      {err && <p className="text-sm text-danger">{err}</p>}
      {rows !== undefined && plans.length === 0 && (
        <p className="text-xs text-gray-500">প্ল্যান তৈরি হচ্ছে, একটু অপেক্ষা করে ফাইল বাছুন।</p>
      )}

      {result && (
        <div className="space-y-3">
          <p className="text-xs text-gray-400">
            ফাইল: <b>{fileName}</b> · পড়া হয়েছে: {result.mode} · নতুন {result.ops.filter((o) => o.state === 'new').length}
            {' · '}আপডেট {result.ops.filter((o) => o.state === 'update').length}
            {' · '}অপরিবর্তিত {result.ops.filter((o) => o.state === 'skip').length}
            {' · '}বাদ {result.errors.length}
          </p>

          {result.ops.length > 0 && (
            <div className="max-h-72 overflow-y-auto">
              {result.ops.map((o, i) => (
                <div key={i} className={`flex justify-between gap-3 border-t border-border py-1.5 text-xs first:border-0 ${o.state === 'skip' ? 'opacity-50' : ''}`}>
                  <span className="min-w-0 whitespace-pre-line break-words"><b>Plan {o.plan}</b> · {o.label}</span>
                  <span className={`shrink-0 ${o.state === 'new' ? 'text-emerald' : o.state === 'update' ? 'text-neon' : 'text-gray-400'}`}>
                    {o.state === 'new' ? 'নতুন' : o.state === 'update' ? 'আপডেট' : 'আগেই আছে'}
                  </span>
                </div>
              ))}
            </div>
          )}

          {result.errors.length > 0 && (
            <div className="rounded-lg border border-danger/50 bg-danger/10 p-3 text-xs">
              <p className="mb-1 font-semibold text-danger">বাদ গেছে (ঠিক করে আবার দিতে পারেন):</p>
              {result.errors.slice(0, 15).map((e, i) => <p key={i} className="text-gray-300">{e}</p>)}
              {result.errors.length > 15 && <p className="text-gray-500">...আরও {result.errors.length - 15}টি</p>}
            </div>
          )}

          <div className="flex gap-2">
            <button onClick={save} disabled={todo.length === 0}
              className="rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black disabled:opacity-40">
              নিশ্চিত করে প্রয়োগ ({todo.length}টি)
            </button>
            <button onClick={() => { setText(''); setFileName('') }}
              className="rounded-lg border border-border px-4 py-2 text-sm">বাতিল</button>
          </div>
        </div>
      )}
    </div>
  )
}