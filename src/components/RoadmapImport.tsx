import { useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Upload, Download } from 'lucide-react'
import { db } from '../db/db'
import { readTextFile, parseTable } from '../lib/textImport'
import { readFile } from '../lib/yt/parse'
import { download } from '../lib/download'
import { normalizeMilestone, planImport, type RoadmapInput } from '../lib/roadmap'

const MAX_FILE = 5 * 1024 * 1024

const badge = (s: 'new' | 'update' | 'skip') =>
  s === 'new' ? { t: 'নতুন', c: 'text-emerald' }
  : s === 'update' ? { t: 'আপডেট', c: 'text-neon' }
  : { t: 'আগেই আছে', c: 'text-gray-400' }

export default function RoadmapImport() {
  const fileRef = useRef<HTMLInputElement>(null)
  const cats = useLiveQuery(() => db.roadmapCategories.toArray(), [])
  const msRows = useLiveQuery(() => db.milestones.toArray(), [])
  const [inputs, setInputs] = useState<RoadmapInput[]>([])
  const [fileName, setFileName] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const plan = useMemo(() => {
    if (!inputs.length || !cats || !msRows) return null
    return planImport(inputs, cats, msRows.map((r) => normalizeMilestone(r)))
  }, [inputs, cats, msRows])

  const todoCats = plan ? plan.catOps.filter((o) => o.state !== 'skip') : []
  const todoMs = plan ? plan.msOps.filter((o) => o.state !== 'skip') : []
  const count = (list: { state: string }[], s: string) => list.filter((o) => o.state === s).length

  async function onFile(file?: File) {
    if (!file) return
    setMsg(''); setErr('')
    try {
      if (file.size > MAX_FILE) throw new Error('ফাইল ৫MB-এর বেশি বড়।')
      const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
      let next: RoadmapInput[]
      if (ext === 'xlsx' || ext === 'xls') {
        let tables
        try { tables = await readFile(file) } catch {
          throw new Error('Excel ফাইল পড়া যায়নি। ফাইলটি নষ্ট বা পাসওয়ার্ড-সুরক্ষিত হতে পারে।')
        }
        next = tables.map((t) => ({ name: file.name, sheet: t.sheet, rows: t.rows }))
        if (next.length === 0) throw new Error('Excel ফাইলে কোনো শিট পাওয়া যায়নি।')
      } else if (ext === 'csv' || ext === 'tsv') {
        next = [{ name: file.name, rows: parseTable(await readTextFile(file)) }]
      } else {
        throw new Error('অসমর্থিত ফাইল। CSV বা Excel (.xlsx / .xls) দিন।')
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
      const res = await db.transaction('rw', db.roadmapCategories, db.milestones, async () => {
        // সংরক্ষণের মুহূর্তের ডেটা থেকে আবার হিসাব, তাই প্রিভিউ পুরনো হলেও ডুপ্লিকেট হয় না
        const cs = await db.roadmapCategories.toArray()
        const ms = (await db.milestones.toArray()).map((m) => normalizeMilestone(m))
        const r = planImport(inputs, cs, ms)
        const now = new Date().toISOString()
        const idByKey = new Map<string, number>()
        const nameByKey = new Map<string, string>()
        cs.forEach((c) => {
          if (c.id !== undefined) { idByKey.set(c.key, c.id); nameByKey.set(c.key, c.name) }
        })
        let ca = 0, cu = 0, ma = 0, mu = 0

        for (const op of r.catOps) {
          if (op.state === 'new') {
            const id = await db.roadmapCategories.add({
              key: op.key, name: op.name, type: op.type ?? '', createdAt: now, source,
            })
            idByKey.set(op.key, id)
            nameByKey.set(op.key, op.name)
            ca++
          } else if (op.state === 'update' && op.existing?.id !== undefined) {
            await db.roadmapCategories.update(op.existing.id, { type: op.type ?? op.existing.type })
            cu++
          }
        }

        for (const op of r.msOps) {
          if (op.state === 'skip') continue
          const catId = idByKey.get(op.catKey)
          const catName = nameByKey.get(op.catKey) ?? op.catName
          if (op.state === 'new') {
            await db.milestones.add({
              title: op.title, categoryId: catId, area: catName,
              status: op.status ?? '', targetDate: op.targetDate ?? '', notes: op.notes ?? '', source,
            })
            ma++
          } else if (op.existing?.id !== undefined) {
            const ex = op.existing
            const patch: Record<string, unknown> = {}
            if (op.status) patch.status = op.status
            if (op.targetDate) patch.targetDate = op.targetDate
            if (op.notes && !ex.notes.includes(op.notes)) {
              patch.notes = ex.notes ? `${ex.notes}\n${op.notes}` : op.notes
            }
            if (catId !== undefined) { patch.categoryId = catId; patch.area = catName }
            await db.milestones.update(ex.id as number, patch as never)
            mu++
          }
        }
        return { ca, cu, ma, mu }
      })
      setMsg(`ক্যাটাগরি: ${res.ca}টি নতুন, ${res.cu}টি আপডেট। মাইলস্টোন: ${res.ma}টি নতুন, ${res.mu}টি আপডেট।`)
      setInputs([]); setFileName('')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'সংরক্ষণ ব্যর্থ হয়েছে। কিছুই সংরক্ষিত হয়নি।')
    }
    setBusy(false)
  }

  function sample() {
    const csv = '\uFEFFcategory_name,category_type,milestone_title,status,target_date,notes\r\n'
    download('business-roadmap-template.csv', csv, 'text/csv;charset=utf-8')
  }

  return (
    <div className="space-y-3 rounded-lg border border-border bg-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">ফাইল থেকে আমদানি (CSV / Excel)</h3>
        <button className="text-xs text-neon underline" onClick={() => setOpen(!open)}>
          {open ? 'ফরম্যাট লুকান' : 'ফরম্যাট দেখুন'}
        </button>
      </div>

      {open && (
        <div className="space-y-1 text-xs text-gray-400">
          <p><b>প্রথম সারি হেডার।</b> কলাম: <code>category_name</code> (বাধ্যতামূলক), <code>category_type</code>, <code>milestone_title</code>, <code>status</code>, <code>target_date</code>, <code>notes</code>।</p>
          <p>শুধু ক্যাটাগরি তৈরি করতে milestone_title ফাঁকা রাখুন। একই ক্যাটাগরির নাম একাধিক সারিতে লিখলে সব মাইলস্টোন সেই ক্যাটাগরিতে যায়।</p>
          <p><b>status:</b> Idea, Planned, In progress, Done। ফাঁকা থাকলে ফাঁকাই থাকে। <b>target_date:</b> YYYY-MM-DD (যেমন 2028-06-30)। দিন/মাস অস্পষ্ট হলে (03/04/2027) আমদানি বাদ দিয়ে কারণ দেখায়।</p>
          <p>বাংলা কলাম-নামও চলে (ক্যাটাগরির নাম, মাইলস্টোন, অবস্থা, লক্ষ্য তারিখ, নোট)। Excel-এর সব শিট পড়া হয়। CSV অবশ্যই UTF-8 হতে হবে।</p>
          <p>ফাঁকা ঘর কিছু মুছে না এবং কিছু বানায়ও না। একই ফাইল আবার দিলে নতুন কিছু যোগ হয় না।</p>
          <button className="mt-1 flex items-center gap-1 text-neon underline" onClick={sample}>
            <Download size={12} /> খালি টেমপ্লেট CSV নামান
          </button>
        </div>
      )}

      <button onClick={() => fileRef.current?.click()}
        className="flex items-center gap-2 rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black">
        <Upload size={16} /> ফাইল বাছুন
      </button>
      <input ref={fileRef} type="file" accept=".csv,.tsv,.xlsx,.xls" className="hidden"
        onChange={(e) => onFile(e.target.files?.[0])} />

      {msg && <p className="text-sm text-emerald">{msg}</p>}
      {err && <p className="text-sm text-danger">{err}</p>}

      {plan && (
        <div className="space-y-3">
          <p className="text-xs text-gray-400">
            ফাইল: <b>{fileName}</b> · ক্যাটাগরি: নতুন {count(plan.catOps, 'new')}, আপডেট {count(plan.catOps, 'update')}
            {' · '}মাইলস্টোন: নতুন {count(plan.msOps, 'new')}, আপডেট {count(plan.msOps, 'update')},
            অপরিবর্তিত {count(plan.msOps, 'skip')}
            {' · '}বাদ {plan.errors.length}
          </p>

          {plan.catOps.length > 0 && (
            <div className="rounded-lg border border-border bg-bg/40 p-3">
              <p className="mb-1 text-xs font-semibold text-gray-300">ক্যাটাগরি ({plan.catOps.length})</p>
              <div className="max-h-48 overflow-y-auto">
                {plan.catOps.map((o) => (
                  <div key={o.key} className={`flex justify-between gap-3 border-t border-border py-1.5 text-xs first:border-0 ${o.state === 'skip' ? 'opacity-50' : ''}`}>
                    <span className="min-w-0 break-words">
                      <b>{o.name}</b>{o.changes.length > 0 && <span className="text-gray-400"> · {o.changes.join(', ')}</span>}
                    </span>
                    <span className={`shrink-0 ${badge(o.state).c}`}>{badge(o.state).t}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {plan.msOps.length > 0 && (
            <div className="rounded-lg border border-border bg-bg/40 p-3">
              <p className="mb-1 text-xs font-semibold text-gray-300">মাইলস্টোন ({plan.msOps.length})</p>
              <div className="max-h-64 overflow-y-auto">
                {plan.msOps.map((o) => (
                  <div key={o.key} className={`border-t border-border py-1.5 text-xs first:border-0 ${o.state === 'skip' ? 'opacity-50' : ''}`}>
                    <div className="flex justify-between gap-3">
                      <span className="min-w-0 break-words"><b>{o.title}</b> <span className="text-gray-500">· {o.catName}</span></span>
                      <span className={`shrink-0 ${badge(o.state).c}`}>{badge(o.state).t}</span>
                    </div>
                    {o.changes.length > 0 && <p className="whitespace-pre-line break-words text-gray-400">{o.changes.join(' · ')}</p>}
                  </div>
                ))}
              </div>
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
            <button onClick={save} disabled={busy || todoCats.length + todoMs.length === 0}
              className="rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black disabled:opacity-40">
              নিশ্চিত করে আমদানি ({todoCats.length} ক্যাটাগরি, {todoMs.length} মাইলস্টোন)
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