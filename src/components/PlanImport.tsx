import { useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Upload, Download } from 'lucide-react'
import { db } from '../db/db'
import { readTextFile, parseTable, mapHeaders, bnDigits, normKey } from '../lib/textImport'
import { readFile } from '../lib/yt/parse'
import { parseDate } from '../lib/yt/normalize'
import { emptyPlan, normalizePlan, type Plan, type MarkRow } from '../lib/planTypes'
import { download } from '../lib/download'

const ALIAS: Record<string, string[]> = {
  name: ['plan', 'plan name', 'name', 'title', 'প্ল্যান', 'পরিকল্পনা', 'প্ল্যানের নাম', 'নাম'],
  institution: ['institution', 'university', 'college', 'organization', 'ইনস্টিটিউশন', 'বিশ্ববিদ্যালয়', 'প্রতিষ্ঠান'],
  condition: ['condition', 'activate if', 'শর্ত'],
  priority: ['priority', 'order', 'rank', 'অগ্রাধিকার', 'ক্রম'],
  status: ['status', 'অবস্থা'],
  target: ['target', 'unit', 'লক্ষ্য', 'ইউনিট'],
  preferred: ['preferred', 'preferred subject', 'পছন্দের বিষয়', 'পছন্দ'],
  subjects: ['subjects', 'subject list', 'বিষয়সমূহ'],
  deadline: ['deadline', 'application deadline', 'due date', 'ডেডলাইন', 'আবেদনের শেষ তারিখ', 'শেষ তারিখ'],
  requirements: ['requirements', 'required documents', 'প্রয়োজনীয়তা', 'শর্তাবলী', 'প্রয়োজনীয় কাগজপত্র'],
  notes: ['notes', 'note', 'নোট'],
  section: ['section', 'part', 'অংশ'],
  subject: ['subject', 'বিষয়'],
  marks: ['marks', 'mark', 'নম্বর', 'মার্কস'],
}

const PLAN_COLS = [
  'name', 'institution', 'condition', 'priority', 'status', 'target',
  'preferred', 'subjects', 'deadline', 'requirements', 'notes',
]
const TEXT_FIELDS = ['institution', 'condition', 'status', 'target', 'preferred', 'requirements'] as const
type TextField = (typeof TEXT_FIELDS)[number]

const LABEL: Record<string, string> = {
  institution: 'প্রতিষ্ঠান', condition: 'শর্ত', status: 'অবস্থা', target: 'লক্ষ্য/ইউনিট',
  preferred: 'পছন্দের বিষয়', requirements: 'প্রয়োজনীয়তা', deadline: 'ডেডলাইন', priority: 'অগ্রাধিকার',
}

const SHORT_MAX = 300
const LONG_MAX = 5000
const NAME_MAX = 120
const MAX_FILE = 5 * 1024 * 1024

interface Patch {
  key: string
  name: string
  text: Partial<Record<TextField, string>>
  priority?: number
  deadline?: string
  marks: MarkRow[]
  subjects: string[]
  notes: string[]
}
interface Input { name: string; sheet?: string; rows?: string[][]; text?: string }
interface Item {
  patch: Patch
  existing?: Plan
  doc: Plan
  changes: string[]
  state: 'new' | 'update' | 'skip'
}

const short = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n)}…` : s)

// একই প্যাচ প্রিভিউ ও সংরক্ষণ দুই জায়গায় ব্যবহার হয়
function applyPatch(old: Plan | undefined, p: Patch, source: string):
  { doc: Plan; changes: string[]; state: Item['state'] } {
  const doc: Plan = old
    ? { ...old, marks: old.marks.map((m) => ({ ...m })) }
    : { ...emptyPlan(p.name), key: p.key, source }
  const changes: string[] = []
  const was = (v: string) => (v ? ` (আগে "${short(v, 40)}")` : '')

  for (const f of TEXT_FIELDS) {
    const v = p.text[f]
    if (v !== undefined && v !== doc[f]) {
      changes.push(`${LABEL[f]}: ${short(v)}${was(doc[f])}`)
      doc[f] = v
    }
  }
  if (p.priority !== undefined && p.priority !== doc.priority) {
    changes.push(`${LABEL.priority}: ${p.priority}${doc.priority !== undefined ? ` (আগে ${doc.priority})` : ''}`)
    doc.priority = p.priority
  }
  if (p.deadline !== undefined && p.deadline !== doc.deadline) {
    changes.push(`${LABEL.deadline}: ${p.deadline}${was(doc.deadline)}`)
    doc.deadline = p.deadline
  }

  const list = doc.subjects.split(',').map((s) => s.trim()).filter(Boolean)
  for (const s of p.subjects) {
    if (!list.some((x) => x.toLowerCase() === s.toLowerCase())) {
      list.push(s)
      changes.push(`বিষয় যোগ: ${s}`)
    }
  }
  doc.subjects = list.join(', ')

  for (const m of p.marks) {
    const same = (r: MarkRow) =>
      r.section.trim().toLowerCase() === m.section.trim().toLowerCase() &&
      r.subject.trim().toLowerCase() === m.subject.trim().toLowerCase()
    const i = doc.marks.findIndex(same)
    const label = `${m.section ? `${m.section} / ` : ''}${m.subject} → ${m.marks}`
    if (i < 0) {
      doc.marks.push({ ...m })
      changes.push(`নম্বর: ${label}`)
    } else if (doc.marks[i].marks !== m.marks) {
      changes.push(`নম্বর: ${label} (আগে ${doc.marks[i].marks})`)
      doc.marks[i] = { ...doc.marks[i], marks: m.marks }
    }
  }

  for (const n of p.notes) {
    if (!doc.notes.includes(n)) {
      doc.notes = doc.notes ? `${doc.notes}\n${n}` : n
      changes.push(`নোট যোগ: ${short(n, 80)}`)
    }
  }

  const state: Item['state'] = !old ? 'new' : changes.length ? 'update' : 'skip'
  return { doc, changes, state }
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

function parsePriority(raw: string): number | undefined {
  const s = bnDigits(raw).trim()
  if (/^\d{1,3}$/.test(s)) return Number(s)
  return /^[a-z]$/i.test(s) ? s.toUpperCase().charCodeAt(0) - 64 : undefined
}

function build(inputs: Input[], plans: Plan[], target: Plan | undefined) {
  const patches = new Map<string, Patch>()
  const errors: string[] = []
  const warnings: string[] = []
  const modes = new Set<string>()

  const patchFor = (key: string, name: string) => {
    let p = patches.get(key)
    if (!p) {
      p = { key, name, text: {}, marks: [], subjects: [], notes: [] }
      patches.set(key, p)
    }
    return p
  }

  // পুরনো "A/B/C/D" লেখা থাকলে আগে থেকে থাকা সেই প্ল্যানে মেলানো হয়
  const resolve = (raw: string): { key: string; name: string } | null => {
    const n = raw.trim()
    if (!n) return null
    const m = /^(?:plan\s*)?([a-d])$/i.exec(n)
    if (m) {
      const e = plans.find((p) => p.plan === m[1].toUpperCase())
      if (e) return { key: e.key, name: e.name }
    }
    const key = normKey(n)
    return key ? { key, name: n } : null
  }

  const setText = (p: Patch, f: TextField, v: string, ref: string) => {
    if (v.length > (f === 'requirements' ? LONG_MAX : SHORT_MAX)) {
      errors.push(`${ref}: "${LABEL[f]}" অনেক বড়, ছোট করুন`)
      return
    }
    const cur = p.text[f]
    if (cur !== undefined && cur !== v) {
      warnings.push(`${ref}: "${LABEL[f]}" আগের সারির সাথে মেলেনি, প্রথম মান রাখা হয়েছে`)
      return
    }
    p.text[f] = v
  }

  const addMark = (p: Patch, section: string, subject: string, marks: number, ref: string) => {
    if (section.length > NAME_MAX || subject.length > NAME_MAX) {
      errors.push(`${ref}: অংশ/বিষয়ের নাম অনেক বড়`)
      return
    }
    const old = p.marks.find(
      (m) => m.section.toLowerCase() === section.toLowerCase() && m.subject.toLowerCase() === subject.toLowerCase())
    if (old) {
      if (old.marks !== marks) warnings.push(`${ref}: "${subject}"-এর নম্বর আগের সারির সাথে মেলেনি, প্রথম মান রাখা হয়েছে`)
      return
    }
    p.marks.push({ section, subject, marks })
  }

  for (const inp of inputs) {
    const where = inp.sheet ? `${inp.sheet} · ` : ''
    const rows = inp.rows
    const idx = rows && rows.length ? mapHeaders(rows[0], ALIAS) : {}
    const recognized = PLAN_COLS.some((k) => idx[k] !== undefined) || idx.subject !== undefined

    if (rows && recognized) {
      modes.add('টেবিল (কলাম-ভিত্তিক)')
      if (rows.length < 2) { errors.push(`${where}ফাইলে কোনো ডেটা সারি নেই`); continue }
      rows.slice(1).forEach((r, i) => {
        if (r.every((c) => c === '')) return
        const ref = `${where}সারি ${i + 2}`
        const get = (k: string) => (idx[k] === undefined ? '' : (r[idx[k]] ?? '').trim())

        const who = get('name') || get('institution')
        if (who.length > NAME_MAX) { errors.push(`${ref}: প্ল্যানের নাম ${NAME_MAX} অক্ষরের বেশি`); return }
        let res = resolve(who)
        if (!res) {
          if (!target) {
            errors.push(`${ref}: প্ল্যানের নাম নেই (নাম/প্রতিষ্ঠান কলাম দিন, বা উপরে প্ল্যান বাছুন)`)
            return
          }
          res = { key: target.key, name: target.name }
        }
        const p = patchFor(res.key, res.name)

        for (const f of TEXT_FIELDS) {
          const v = get(f)
          if (v) setText(p, f, v, ref)
        }

        const pri = get('priority')
        if (pri) {
          const n = parsePriority(pri)
          if (n === undefined) errors.push(`${ref}: অগ্রাধিকার সংখ্যা বা A–Z অক্ষর হতে হবে ("${pri}")`)
          else if (p.priority !== undefined && p.priority !== n) warnings.push(`${ref}: অগ্রাধিকার আগের সারির সাথে মেলেনি, প্রথম মান রাখা হয়েছে`)
          else p.priority = n
        }

        const dl = get('deadline')
        if (dl) {
          const d = parseDate(dl)
          if (!d) errors.push(`${ref}: ডেডলাইন পড়া যায়নি বা অস্পষ্ট ("${dl}"), YYYY-MM-DD লিখুন`)
          else if (p.deadline !== undefined && p.deadline !== d) warnings.push(`${ref}: ডেডলাইন আগের সারির সাথে মেলেনি, প্রথম মান রাখা হয়েছে`)
          else p.deadline = d
        }

        const subs = get('subjects')
        if (subs) subs.split(/[,;|]/).map((s) => s.trim()).filter(Boolean).forEach((s) => p.subjects.push(s))

        const note = get('notes')
        if (note) {
          if (note.length > LONG_MAX) errors.push(`${ref}: নোট অনেক বড়`)
          else p.notes.push(note)
        }

        const sub = get('subject')
        const mk = bnDigits(get('marks'))
        if (sub) {
          if (mk === '') p.subjects.push(sub)
          else if (/^\d+(\.\d+)?$/.test(mk) && Number(mk) <= 1000) addMark(p, get('section'), sub, Number(mk), ref)
          else errors.push(`${ref}: নম্বর ০–১০০০ এর সংখ্যা হতে হবে ("${mk}")`)
        } else if (mk) {
          errors.push(`${ref}: নম্বর আছে কিন্তু বিষয় নেই`)
        }
      })
      continue
    }

    if (inp.text !== undefined) {
      const lines = inp.text.split(/\r?\n/).map((l) => l.trim())
        .filter((l) => l && !l.startsWith('#') && !l.startsWith('//'))
      if (lines.length === 0) { errors.push(`${where}ফাইল খালি`); continue }
      if (!target) {
        errors.push('এই লেখা কোন প্ল্যানে যাবে তা উপরে বাছুন (কোনো প্ল্যান না থাকলে আগে CSV/Excel দিয়ে তৈরি করুন)')
        continue
      }
      const p = patchFor(target.key, target.name)
      const parsed = lines.map(marksLine)
      if (parsed.every((x) => x !== null)) {
        modes.add('নম্বর তালিকা (টেক্সট)')
        parsed.forEach((m, i) => m && addMark(p, m.section, m.subject, m.marks, `লাইন ${i + 1}`))
      } else {
        modes.add('নোট (টেক্সট)')
        const body = inp.text.trim()
        if (body.length > LONG_MAX) errors.push(`${where}লেখা ${LONG_MAX} অক্ষরের বেশি বড়`)
        else p.notes.push(`[${inp.name}]\n${body}`)
      }
      continue
    }

    errors.push(
      `${where}কলাম চেনা যায়নি। সমর্থিত কলাম: plan, institution, priority, status, target, preferred, subjects, deadline, requirements, notes, section, subject, marks`)
  }

  const source = inputs[0]?.name ?? ''
  const items: Item[] = [...patches.values()].map((patch) => {
    const existing = plans.find((p) => p.key === patch.key)
    return { patch, existing, ...applyPatch(existing, patch, source) }
  })
  return { items, errors, warnings, modes: [...modes], source }
}

const input =
  'rounded-lg border border-border bg-bg px-2 py-1.5 text-sm outline-none focus:border-neon'

export default function PlanImport() {
  const fileRef = useRef<HTMLInputElement>(null)
  const rows = useLiveQuery(() => db.educationPlans.toArray(), [])
  const [inputs, setInputs] = useState<Input[]>([])
  const [fileName, setFileName] = useState('')
  const [targetId, setTargetId] = useState<number | ''>('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [open, setOpen] = useState(false)

  const plans = useMemo(() => (rows ?? []).map((r) => normalizePlan(r)), [rows])
  const targetPlan = plans.find((p) => p.id === targetId)
  const result = useMemo(
    () => (inputs.length ? build(inputs, plans, targetPlan) : null),
    [inputs, plans, targetPlan],
  )
  const todo = result ? result.items.filter((i) => i.state !== 'skip') : []

  async function onFile(file?: File) {
    if (!file) return
    setMsg(''); setErr('')
    try {
      if (file.size > MAX_FILE) throw new Error('ফাইল ৫MB-এর বেশি বড়।')
      const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
      let next: Input[]
      if (ext === 'xlsx' || ext === 'xls') {
        let tables
        try { tables = await readFile(file) } catch {
          throw new Error('Excel ফাইল পড়া যায়নি। ফাইলটি নষ্ট বা পাসওয়ার্ড-সুরক্ষিত হতে পারে।')
        }
        next = tables.map((t) => ({ name: file.name, sheet: t.sheet, rows: t.rows }))
        if (next.length === 0) throw new Error('Excel ফাইলে কোনো শিট পাওয়া যায়নি।')
      } else if (['csv', 'tsv', 'txt', 'text', 'md'].includes(ext)) {
        const text = await readTextFile(file)
        const plain = ext === 'txt' || ext === 'text' || ext === 'md'
        next = [{ name: file.name, text, rows: plain ? undefined : parseTable(text) }]
      } else {
        throw new Error('অসমর্থিত ফাইল। CSV, Excel (.xlsx/.xls) বা টেক্সট (.txt) দিন।')
      }
      setInputs(next)
      setFileName(file.name)
    } catch (e) {
      setInputs([]); setFileName('')
      setErr(e instanceof Error ? e.message : 'ফাইল পড়া যায়নি')
    }
    if (fileRef.current) fileRef.current.value = ''
  }

  async function save() {
    if (!result) return
    setErr(''); setMsg('')
    try {
      let added = 0, updated = 0
      await db.transaction('rw', db.educationPlans, async () => {
        const all = (await db.educationPlans.toArray()).map((r) => normalizePlan(r))
        for (const it of result.items) {
          const existing = all.find((p) => p.key === it.patch.key)
          const r = applyPatch(existing, it.patch, result.source)
          if (existing && r.state === 'skip') continue
          const doc = { ...r.doc, updatedAt: new Date().toISOString() }
          if (existing?.id !== undefined) {
            await db.educationPlans.put(doc)
            updated++
          } else {
            delete doc.id
            await db.educationPlans.add(doc)
            added++
          }
        }
      })
      setMsg(`${added}টি নতুন প্ল্যান তৈরি, ${updated}টি আপডেট হয়েছে।`)
      setInputs([]); setFileName('')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'সংরক্ষণ ব্যর্থ হয়েছে')
    }
  }

  function sample() {
    const csv =
      '\uFEFFplan,institution,priority,status,target,preferred,subjects,deadline,requirements,notes,section,subject,marks\r\n' +
      'উদাহরণ প্ল্যান (এই দুই সারি মুছে নিজের তথ্য দিন),উদাহরণ প্রতিষ্ঠান,1,,,,,2027-01-31,,,,,\r\n' +
      'উদাহরণ প্ল্যান (এই দুই সারি মুছে নিজের তথ্য দিন),,,,,,,,,,MCQ,English,25\r\n'
    download('education-plans-template.csv', csv, 'text/csv;charset=utf-8')
  }

  const newCount = result ? result.items.filter((i) => i.state === 'new').length : 0
  const updCount = result ? result.items.filter((i) => i.state === 'update').length : 0

  return (
    <div className="space-y-3 rounded-lg border border-border bg-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">ফাইল থেকে Education Plan আমদানি (CSV / Excel / টেক্সট)</h3>
        <button className="text-xs text-neon underline" onClick={() => setOpen(!open)}>
          {open ? 'ফরম্যাট লুকান' : 'ফরম্যাট দেখুন'}
        </button>
      </div>

      {open && (
        <div className="space-y-1 text-xs text-gray-400">
          <p><b>প্রতিটি সারি একটি প্ল্যানের তথ্য।</b> প্রথম সারি হেডার। একই প্ল্যানের নাম একাধিক সারিতে লিখলে সব তথ্য একটি প্ল্যানে জমা হয়।</p>
          <p><b>কলাম (সবই ঐচ্ছিক, শুধু নাম/প্রতিষ্ঠান বাদে):</b> plan (নাম), institution, priority (১, ২... বা A, B...), status, target, preferred, subjects, deadline (YYYY-MM-DD), requirements, notes।</p>
          <p><b>নম্বর কাঠামো:</b> section, subject, marks কলাম, প্রতি সারিতে একটি বিষয়। marks ফাঁকা হলে বিষয়টি শুধু "বিষয়সমূহ"-তে যায়।</p>
          <p><b>টেক্সট (.txt):</b> সব লাইন <code>English: 25</code> ধরনের হলে নম্বর তালিকা, নইলে নোট। উপরে প্ল্যান বাছতে হবে।</p>
          <p>বাংলা কলাম-নামও চলে (প্ল্যান, প্রতিষ্ঠান, অবস্থা, ডেডলাইন, নোট ইত্যাদি)। Excel-এর সব শিট পড়া হয়। ফাঁকা ঘর ফাঁকাই থাকে, কিছু বানানো হয় না এবং আগের মান মুছে না।</p>
          <button className="mt-1 flex items-center gap-1 text-neon underline" onClick={sample}>
            <Download size={12} /> টেমপ্লেট CSV নামান
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button onClick={() => fileRef.current?.click()}
          className="flex items-center gap-2 rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black">
          <Upload size={16} /> ফাইল বাছুন
        </button>
        <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,.text,.md,.xlsx,.xls" className="hidden"
          onChange={(e) => onFile(e.target.files?.[0])} />
        <label className="flex items-center gap-2 text-xs text-gray-400">
          ফাইলে প্ল্যানের নাম না থাকলে কোন প্ল্যানে?
          <select className={input} value={targetId}
            onChange={(e) => setTargetId(e.target.value ? Number(e.target.value) : '')}>
            <option value="">— বাছুন —</option>
            {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      </div>

      {msg && <p className="text-sm text-emerald">{msg}</p>}
      {err && <p className="text-sm text-danger">{err}</p>}

      {result && (
        <div className="space-y-3">
          <p className="text-xs text-gray-400">
            ফাইল: <b>{fileName}</b> · পড়া হয়েছে: {result.modes.join(', ') || '—'}
            {' · '}নতুন প্ল্যান {newCount} · আপডেট {updCount}
            {' · '}অপরিবর্তিত {result.items.length - newCount - updCount} · বাদ {result.errors.length}
          </p>

          {result.items.length > 0 && (
            <div className="max-h-80 space-y-2 overflow-y-auto">
              {result.items.map((it) => (
                <div key={it.patch.key} className={`rounded-lg border border-border bg-bg/40 p-3 text-xs ${it.state === 'skip' ? 'opacity-50' : ''}`}>
                  <div className="flex justify-between gap-3">
                    <b className="min-w-0 break-words text-sm">{it.patch.name}</b>
                    <span className={`shrink-0 ${it.state === 'new' ? 'text-emerald' : it.state === 'update' ? 'text-neon' : 'text-gray-400'}`}>
                      {it.state === 'new' ? 'নতুন প্ল্যান' : it.state === 'update' ? 'আপডেট' : 'আগেই আছে, অপরিবর্তিত'}
                    </span>
                  </div>
                  {it.changes.length > 0
                    ? <ul className="mt-1 list-disc space-y-0.5 pl-5 text-gray-300">{it.changes.map((c, i) => <li key={i} className="whitespace-pre-line break-words">{c}</li>)}</ul>
                    : it.state === 'new' && <p className="mt-1 text-gray-500">শুধু নাম, বাকি তথ্য ফাইলে ছিল না, তাই ফাঁকা থাকবে।</p>}
                </div>
              ))}
            </div>
          )}

          {result.warnings.length > 0 && (
            <div className="rounded-lg border border-border bg-bg/40 p-3 text-xs text-gray-400">
              {result.warnings.slice(0, 10).map((w, i) => <p key={i}>⚠ {w}</p>)}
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
            <button onClick={() => { setInputs([]); setFileName('') }}
              className="rounded-lg border border-border px-4 py-2 text-sm">বাতিল</button>
          </div>
        </div>
      )}
    </div>
  )
}