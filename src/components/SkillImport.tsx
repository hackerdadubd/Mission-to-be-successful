import { useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Upload, Download } from 'lucide-react'
import { db } from '../db/db'
import { readTextFile, parseTable } from '../lib/textImport'
import { readFile } from '../lib/yt/parse'
import { download } from '../lib/download'
import { normalizeSkill, planSkillImport, type SkillInput } from '../lib/skills'

const MAX_FILE = 5 * 1024 * 1024

const badge = (s: 'new' | 'update' | 'skip') =>
  s === 'new' ? { t: 'নতুন', c: 'text-emerald' }
  : s === 'update' ? { t: 'আপডেট', c: 'text-neon' }
  : { t: 'আগেই আছে', c: 'text-gray-400' }

export default function SkillImport() {
  const fileRef = useRef<HTMLInputElement>(null)
  const rows = useLiveQuery(() => db.skills.toArray(), [])
  const [inputs, setInputs] = useState<SkillInput[]>([])
  const [fileName, setFileName] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const plan = useMemo(() => {
    if (!inputs.length || !rows) return null
    return planSkillImport(inputs, rows.map((r) => normalizeSkill(r)))
  }, [inputs, rows])

  const todo = plan ? plan.ops.filter((o) => o.state !== 'skip') : []
  const count = (s: string) => (plan ? plan.ops.filter((o) => o.state === s).length : 0)

  async function onFile(file?: File) {
    if (!file) return
    setMsg(''); setErr('')
    try {
      if (file.size > MAX_FILE) throw new Error('ফাইল ৫MB-এর বেশি বড়।')
      const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
      let next: SkillInput[]
      if (ext === 'xlsx' || ext === 'xls') {
        let tables
        try { tables = await readFile(file) } catch {
          throw new Error('Excel ফাইল পড়া যায়নি। ফাইলটি নষ্ট বা পাসওয়ার্ড-সুরক্ষিত হতে পারে।')
        }
        next = tables.map((t) => ({ name: file.name, sheet: t.sheet, rows: t.rows }))
        if (next.length === 0) throw new Error('Excel ফাইলে কোনো শিট পাওয়া যায়নি।')
      } else if (ext === 'csv' || ext === 'tsv') {
        next = [{ name: file.name, rows: parseTable(await readTextFile(file)) }]
      } else if (ext === 'txt' || ext === 'text') {
        next = [{ name: file.name, text: await readTextFile(file) }]
      } else {
        throw new Error('অসমর্থিত ফাইল। CSV, Excel (.xlsx / .xls) বা Text (.txt) দিন।')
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
    if (!plan) return
    setBusy(true); setErr(''); setMsg('')
    const source = fileName
    try {
      const res = await db.transaction('rw', db.skills, async () => {
        // সংরক্ষণের মুহূর্তের ডেটা থেকে আবার হিসাব, তাই প্রিভিউ পুরনো হলেও ডুপ্লিকেট হয় না
        const current = (await db.skills.toArray()).map((r) => normalizeSkill(r))
        const r = planSkillImport(inputs, current)
        let added = 0, updated = 0, skipped = 0
        for (const op of r.ops) {
          if (op.state === 'skip') { skipped++; continue }
          if (op.state === 'new') {
            const doc: Record<string, unknown> = {
              category: op.category, name: op.name,
              currentLevel: op.currentLevel ?? '', targetLevel: op.targetLevel ?? '',
              hours: 0, lessons: op.lessons ?? 0, practiceTasks: 0, labs: 0,
              projectLink: '', notes: op.notes ?? '', lastPracticed: '',
              status: op.status ?? '', source,
            }
            if (op.progress !== undefined) doc.progress = op.progress
            await db.skills.add(doc)
            added++
          } else if (op.existing?.id !== undefined) {
            const ex = op.existing
            const patch: Record<string, unknown> = {}
            if (op.currentLevel) patch.currentLevel = op.currentLevel
            if (op.targetLevel) patch.targetLevel = op.targetLevel
            if (op.progress !== undefined) patch.progress = op.progress
            if (op.lessons !== undefined) patch.lessons = op.lessons
            if (op.status) patch.status = op.status
            if (op.notes && !ex.notes.includes(op.notes)) patch.notes = ex.notes ? `${ex.notes}\n${op.notes}` : op.notes
            if (!ex.source) patch.source = source
            await db.skills.update(ex.id as number, patch as never)
            updated++
          }
        }
        return { added, updated, skipped }
      })
      setMsg(`${res.added}টি নতুন, ${res.updated}টি আপডেট, ${res.skipped}টি অপরিবর্তিত (বাদ)।`)
      setInputs([]); setFileName('')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'সংরক্ষণ ব্যর্থ হয়েছে। কিছুই সংরক্ষিত হয়নি।')
    }
    setBusy(false)
  }

  function sample() {
    const csv = '\uFEFFcategory,skill_name,current_level,target_level,progress,completed_lessons,notes,status\r\n'
    download('skills-template.csv', csv, 'text/csv;charset=utf-8')
  }

  return (
    <div className="space-y-3 rounded-lg border border-border bg-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">ফাইল থেকে Skill আমদানি (CSV / Excel / Text)</h3>
        <button className="text-xs text-neon underline" onClick={() => setOpen(!open)}>
          {open ? 'ফরম্যাট লুকান' : 'ফরম্যাট দেখুন'}
        </button>
      </div>

      {open && (
        <div className="space-y-1 text-xs text-gray-400">
          <p><b>CSV / Excel:</b> প্রথম সারি হেডার। বাধ্যতামূলক: <code>category</code>, <code>skill_name</code>। ঐচ্ছিক: <code>current_level</code>, <code>target_level</code> ({'Beginner, Elementary, Intermediate, Advanced, Professional'}), <code>progress</code> (০–১০০), <code>completed_lessons</code>, <code>notes</code>, <code>status</code> (Not Started, In Progress, Completed)।</p>
          <p><b>Text (.txt):</b> প্রতি লাইনে একটি স্কিল। <code>[ক্যাটাগরি]</code> লাইন নিচের সব স্কিলের ক্যাটাগরি ঠিক করে। অথবা প্রতি লাইনে <code>ক্যাটাগরি &gt; স্কিল</code> লিখুন।</p>
          <p>লাইনের ফরম্যাট: <code>স্কিল | current_level | target_level | progress | status | notes</code> (ডানের অংশগুলো বাদ দেওয়া যায়, মাঝেরটি ফাঁকা রাখতে <code>| |</code> লিখুন)। <code>#</code> দিয়ে শুরু লাইন বাদ যায়।</p>
          <p>উদাহরণ: <code>[Web Security]</code> নিচের লাইনে <code>XSS | Beginner | Intermediate | 15 | In Progress</code>।</p>
          <p>ফাঁকা ঘর কিছু মুছে না এবং কিছু বানায়ও না। একই ক্যাটাগরি ও নামের স্কিল আগে থাকলে সেটি আপডেট হয়, নতুন তৈরি হয় না। ফাইল UTF-8 হতে হবে।</p>
          <button className="mt-1 flex items-center gap-1 text-neon underline" onClick={sample}>
            <Download size={12} /> খালি টেমপ্লেট CSV নামান
          </button>
        </div>
      )}

      <button onClick={() => fileRef.current?.click()}
        className="flex items-center gap-2 rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black">
        <Upload size={16} /> ফাইল বাছুন
      </button>
      <input ref={fileRef} type="file" accept=".csv,.tsv,.xlsx,.xls,.txt,.text" className="hidden"
        onChange={(e) => onFile(e.target.files?.[0])} />

      {msg && <p className="text-sm text-emerald">{msg}</p>}
      {err && <p className="text-sm text-danger">{err}</p>}

      {plan && (
        <div className="space-y-3">
          <p className="text-xs text-gray-400">
            ফাইল: <b>{fileName}</b> · পড়া হয়েছে: {plan.modes.join(', ') || '—'}
            {' · '}বৈধ {plan.ops.length}: নতুন {count('new')}, আপডেট {count('update')}, অপরিবর্তিত {count('skip')}
            {' · '}বাদ {plan.errors.length}
          </p>

          {plan.ops.length > 0 && (
            <div className="max-h-80 overflow-y-auto rounded-lg border border-border bg-bg/40 p-3">
              {plan.ops.map((o) => (
                <div key={o.key} className={`border-t border-border py-1.5 text-xs first:border-0 ${o.state === 'skip' ? 'opacity-50' : ''}`}>
                  <div className="flex justify-between gap-3">
                    <span className="min-w-0 break-words"><b>{o.name}</b> <span className="text-gray-500">· {o.category}</span></span>
                    <span className={`shrink-0 ${badge(o.state).c}`}>{badge(o.state).t}</span>
                  </div>
                  {o.changes.length > 0 && <p className="whitespace-pre-line break-words text-gray-400">{o.changes.join(' · ')}</p>}
                </div>
              ))}
            </div>
          )}

          {plan.warnings.length > 0 && (
            <div className="rounded-lg border border-border bg-bg/40 p-3 text-xs text-gray-400">
              {plan.warnings.slice(0, 10).map((w, i) => <p key={i}>⚠ {w}</p>)}
            </div>
          )}

          {plan.errors.length > 0 && (
            <div className="rounded-lg border border-danger/50 bg-danger/10 p-3 text-xs">
              <p className="mb-1 font-semibold text-danger">বাদ গেছে ({plan.errors.length}), ঠিক করে আবার দিতে পারেন:</p>
              {plan.errors.slice(0, 20).map((e, i) => <p key={i} className="text-gray-300">{e}</p>)}
              {plan.errors.length > 20 && <p className="text-gray-500">...আরও {plan.errors.length - 20}টি</p>}
            </div>
          )}

          <div className="flex gap-2">
            <button onClick={save} disabled={busy || todo.length === 0}
              className="rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black disabled:opacity-40">
              নিশ্চিত করে আমদানি ({todo.length}টি)
            </button>
            <button onClick={() => { setInputs([]); setFileName('') }}
              className="rounded-lg border border-border px-4 py-2 text-sm">বাতিল</button>
          </div>
          {plan.errors.length > 0 && (
            <p className="text-[11px] text-gray-500">যে সারিগুলো বাদ গেছে সেগুলো ছাড়া বাকিগুলো আমদানি হবে।</p>
          )}
        </div>
      )}
    </div>
  )
}