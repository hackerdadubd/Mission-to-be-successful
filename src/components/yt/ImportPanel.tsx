import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Upload, Trash2 } from 'lucide-react'
import { db } from '../../db/db'
import { readFile, type RawTable } from '../../lib/yt/parse'
import { buildPlan, type DateOrder, type PlanOptions, type ImportPlan } from '../../lib/yt/normalize'
import { classify, commit, type Classified } from '../../lib/yt/merge'
import { FIELDS, CATEGORY_LABELS } from '../../lib/yt/schema'
import RangeInput from './RangeInput'

interface Item { id: number; table: RawTable; opts: PlanOptions; include: boolean }

const input =
  'rounded-lg border border-border bg-bg px-2 py-1.5 text-sm outline-none focus:border-neon'

const blockReason = (p: ImportPlan) =>
  p.needsDateOrder ? 'তারিখের ক্রম বেছে নিশ্চিত করুন'
  : !p.dateFrom ? 'তারিখ-পরিসর দিন'
  : p.category === 'unknown' || p.metricsFound.length === 0 ? 'ম্যাপিং দিন'
  : ''

export default function ImportPanel() {
  const fileRef = useRef<HTMLInputElement>(null)
  const nextId = useRef(1)
  const [items, setItems] = useState<Item[]>([])
  const [dateOrder, setDateOrder] = useState<DateOrder | ''>('')
  const [cls, setCls] = useState<Record<number, Classified>>({})
  const [errors, setErrors] = useState<string[]>([])
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const history = useLiveQuery(() => db.ytImports.orderBy('importedAt').reverse().toArray(), [])
  const totalRows = useLiveQuery(() => db.ytRows.count(), [])

  const plans = useMemo(
    () => items.map((it) => ({
      it, plan: buildPlan(it.table, { ...it.opts, dateOrder: dateOrder || undefined }),
    })),
    [items, dateOrder],
  )

  useEffect(() => {
    let off = false
    ;(async () => {
      const out: Record<number, Classified> = {}
      try {
        for (const { it, plan } of plans) if (plan) out[it.id] = await classify(plan)
      } catch { /* প্রিভিউ ব্যর্থ হলে সংরক্ষণ বোতাম বন্ধ থাকবে */ }
      if (!off) setCls(out)
    })()
    return () => { off = true }
  }, [plans])

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return
    setBusy(true); setMsg(''); setErrors([])
    const errs: string[] = []
    const added: Item[] = []
    for (const f of Array.from(files)) {
      try {
        for (const t of await readFile(f)) {
          added.push({ id: nextId.current++, table: t, opts: {}, include: true })
        }
      } catch (e) {
        errs.push(`${f.name}: ${e instanceof Error ? e.message : 'পড়া যায়নি'}`)
      }
    }
    setItems((prev) => [...prev, ...added])
    setErrors(errs)
    setBusy(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  const patch = (id: number, p: Partial<Item>) =>
    setItems((prev) => prev.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const patchOpts = (id: number, p: Partial<PlanOptions>) =>
    setItems((prev) => prev.map((x) => (x.id === id ? { ...x, opts: { ...x.opts, ...p } } : x)))

  function setMapping(id: number, current: (string | null)[], index: number, field: string) {
    const next = [...current]
    if (field) next.forEach((f, i) => { if (f === field) next[i] = null })
    next[index] = field || null
    patchOpts(id, { mapping: next })
  }

  const ready = plans.filter(({ it, plan }) => plan && it.include && !blockReason(plan) && cls[it.id])

  async function saveAll() {
    setBusy(true); setErrors([]); setMsg('')
    const errs: string[] = []
    const doneIds: number[] = []
    let a = 0, u = 0, same = 0, older = 0
    for (const { it, plan } of ready) {
      if (!plan) continue
      try {
        const r = await commit(plan)
        a += r.added; u += r.updated; same += r.unchanged; older += r.older
        if (!r.verified) errs.push(`${plan.fileName}: সংরক্ষিত সারির সংখ্যা মেলেনি, আবার চেষ্টা করুন।`)
        else doneIds.push(it.id)
      } catch (e) {
        errs.push(`${plan.fileName}: ${e instanceof Error ? e.message : 'সংরক্ষণ ব্যর্থ'}`)
      }
    }
    setMsg(`যোগ ${a}, আপডেট ${u}, অপরিবর্তিত ${same}, সংরক্ষিত ডেটা নতুনতর বলে বাদ ${older}।`)
    setErrors(errs)
    setItems((prev) => prev.filter((x) => !doneIds.includes(x.id)))
    setBusy(false)
  }

  async function removeImport(id?: number) {
    if (id === undefined || !confirm('এই ইমপোর্টের সারিগুলো মুছবেন? (পরে অন্য ইমপোর্টে আপডেট হওয়া সারিও এর মধ্যে থাকতে পারে)')) return
    await db.transaction('rw', db.ytImports, db.ytRows, async () => {
      await db.ytRows.where('importId').equals(id).delete()
      await db.ytImports.delete(id)
    })
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-border bg-panel p-4 text-sm text-gray-300">
        সব ফাইল শুধু আপনার ব্রাউজারে পড়া হয়, কোথাও আপলোড হয় না। CSV, XLSX/XLS, JSON ও ZIP সমর্থিত,
        একসাথে একাধিক ফাইল বাছা যায়। ফাইলে যে মেট্রিক নেই তা "Not available" থাকে, 0 ধরা হয় না।
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-panel p-4">
        <button onClick={() => fileRef.current?.click()} disabled={busy}
          className="flex items-center gap-2 rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black">
          <Upload size={16} /> ফাইল বাছুন (একাধিক)
        </button>
        <input ref={fileRef} type="file" multiple className="hidden"
          accept=".csv,.xlsx,.xls,.json,.zip" onChange={(e) => onFiles(e.target.files)} />
        <label className="flex items-center gap-2 text-sm text-gray-400">
          তারিখের ক্রম
          <select className={input} value={dateOrder}
            onChange={(e) => setDateOrder(e.target.value as DateOrder | '')}>
            <option value="">স্বয়ংক্রিয় (অস্পষ্ট হলে জিজ্ঞাসা)</option>
            <option value="DMY">দিন/মাস/বছর</option>
            <option value="MDY">মাস/দিন/বছর</option>
          </select>
        </label>
        {busy && <span className="text-sm text-gray-400">প্রসেসিং...</span>}
      </div>

      {msg && <p className="text-sm text-neon">{msg}</p>}
      {errors.map((e) => <p key={e} className="text-sm text-danger">{e}</p>)}

      {plans.map(({ it, plan }) => {
        const drop = () => setItems((p) => p.filter((x) => x.id !== it.id))
        if (!plan) {
          return (
            <div key={it.id} className="rounded-lg border border-border bg-panel p-4 text-sm text-gray-400">
              {it.table.fileName}{it.table.sheet && ` · ${it.table.sheet}`}: যথেষ্ট সারি নেই।
              <button className="ml-3 text-danger underline" onClick={drop}>সরান</button>
            </div>
          )
        }
        const c = cls[it.id]
        const block = blockReason(plan)
        return (
          <div key={it.id} className={`space-y-3 rounded-lg border bg-panel p-4 ${it.include ? 'border-neon/60' : 'border-border'}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-semibold">{plan.fileName}{plan.sheet && ` · ${plan.sheet}`}</p>
                <p className="text-xs text-gray-400">
                  ধরন: <span className="text-neon">{CATEGORY_LABELS[plan.category]}</span>
                  {' · '}সারি: {plan.rows.length}
                  {' · '}পরিসর: {plan.dateFrom ? `${plan.dateFrom} → ${plan.dateTo}` : 'অজানা'}
                  {plan.usedOrder && ` · তারিখ ক্রম ${plan.usedOrder}`}
                </p>
                <p className="text-xs text-gray-400">
                  {c
                    ? <>নতুন <b className="text-neon">{c.add.length}</b> · আপডেট <b className="text-neon">{c.update.length}</b> · অপরিবর্তিত {c.unchanged} · সংরক্ষিত ডেটা নতুনতর (বাদ) {c.older}</>
                    : 'ডেটাবেসের সাথে মেলানো হচ্ছে...'}
                </p>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <label className="flex items-center gap-1">
                  <input type="checkbox" checked={it.include} className="accent-[#C69B70]"
                    onChange={(e) => patch(it.id, { include: e.target.checked })} /> ইমপোর্ট
                </label>
                <button className="text-danger underline" onClick={drop}>বাতিল</button>
              </div>
            </div>

            <p className="text-xs text-gray-300">
              পাওয়া মেট্রিক: {plan.metricsFound.length ? plan.metricsFound.map((m) => FIELDS[m].label).join(', ') : 'কোনোটি নয়'}
            </p>
            <p className="text-xs text-gray-500">
              অচেনা কলাম (মূল নামে সংরক্ষিত হবে): {plan.unmapped.length ? plan.unmapped.join(', ') : 'নেই'}
            </p>
            {plan.warnings.map((w) => <p key={w} className="text-xs text-gray-400">⚠ {w}</p>)}

            {!plan.dateFrom && !plan.needsDateOrder && (
              <RangeInput label="তারিখ-পরিসর দিন:" onApply={(a, b) => patchOpts(it.id, { range: [a, b] })} />
            )}
            {block && <p className="text-xs text-danger">সংরক্ষণ আটকে আছে: {block}</p>}

            <details className="text-sm">
              <summary className="cursor-pointer text-neon">ম্যানুয়াল কলাম ম্যাপিং</summary>
              <div className="mt-2 grid gap-2 md:grid-cols-2">
                {plan.headers.map((h, i) => h && (
                  <label key={i} className="flex items-center justify-between gap-2 text-xs text-gray-400">
                    <span className="min-w-0 truncate">{h}</span>
                    <select className={input} value={plan.mapping[i] ?? ''}
                      onChange={(e) => setMapping(it.id, plan.mapping, i, e.target.value)}>
                      <option value="">— বাদ (extra) —</option>
                      {Object.entries(FIELDS).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}
                    </select>
                  </label>
                ))}
              </div>
            </details>
          </div>
        )
      })}

      {plans.length > 0 && (
        <div className="flex items-center gap-3">
          <button onClick={saveAll} disabled={busy || ready.length === 0}
            className="rounded-lg bg-neon px-5 py-2 text-sm font-semibold text-black disabled:opacity-40">
            নিশ্চিত করে সংরক্ষণ ({ready.length}টি রিপোর্ট)
          </button>
          <button onClick={() => setItems([])} className="rounded-lg border border-border px-4 py-2 text-sm">সব বাতিল</button>
        </div>
      )}

      <div className="space-y-2">
        <h3 className="font-semibold">
          ইমপোর্টের ইতিহাস ({history?.length ?? 0}) · ডেটাবেসে মোট সংরক্ষিত সারি: {totalRows ?? '...'}
        </h3>
        {history && history.length === 0 && (
          <p className="rounded-lg border border-border bg-panel p-4 text-sm text-gray-400">এখনো কিছু ইমপোর্ট হয়নি।</p>
        )}
        {history?.map((h) => (
          <div key={h.id} className="flex items-start justify-between gap-3 rounded-lg border border-border bg-panel p-3 text-sm">
            <div className="min-w-0">
              <p className="truncate font-semibold">{h.fileName}{h.sheet && ` · ${h.sheet}`}</p>
              <p className="text-xs text-gray-400">
                {CATEGORY_LABELS[h.category]} · যোগ {h.added ?? h.rowCount}{h.updated ? `, আপডেট ${h.updated}` : ''}
                {' · '}{h.dateFrom || '—'} → {h.dateTo || '—'} · {new Date(h.importedAt).toLocaleString()}
              </p>
            </div>
            <button onClick={() => removeImport(h.id)} aria-label="Delete" className="shrink-0 text-danger">
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}