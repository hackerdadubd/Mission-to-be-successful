import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Pencil, Trash2 } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { format, subMonths, parse } from 'date-fns'
import { db } from '../db/db'
import { todayStr } from '../lib/dates'

type Tx = {
  id?: number
  date: string
  type: 'Income' | 'Expense' | 'Savings'
  category: string
  amount: number
  currency: 'USD' | 'BDT'
  note: string
}

const incomeCats = [
  'Fiverr', 'Direct international clients', 'Cybersecurity services',
  'Bug bounty', 'YouTube', 'Remote jobs', 'Other',
]
const expenseCats = [
  'Education', 'Accommodation', 'Food', 'Internet', 'Software',
  'Equipment', 'Business', 'Personal', 'Travel', 'Other',
]
const catsFor = (t: Tx['type']) =>
  t === 'Income' ? incomeCats : t === 'Expense' ? expenseCats : ['Savings']

const input =
  'w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-neon'

const empty = (): Omit<Tx, 'id'> => ({
  date: todayStr(), type: 'Income', category: incomeCats[0],
  amount: 0, currency: 'USD', note: '',
})

const usd = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`

export default function Finance() {
  const rows = useLiveQuery(() => db.transactions.toArray(), [])
  const rateRow = useLiveQuery(() => db.settings.get('usdToBdt'), [])
  const targetRow = useLiveQuery(() => db.settings.get('monthlyTargetUsd'), [])

  const [rateInput, setRateInput] = useState('')
  const [targetInput, setTargetInput] = useState('')
  const [month, setMonth] = useState(format(new Date(), 'yyyy-MM')) // '' = সব সময়
  const [form, setForm] = useState(empty())
  const [editingId, setEditingId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')

  useEffect(() => {
    if (rateRow) setRateInput(String(rateRow.value ?? ''))
  }, [rateRow])
  useEffect(() => {
    if (targetRow) setTargetInput(String(targetRow.value ?? ''))
  }, [targetRow])

  const rate = Number(rateRow?.value) || 0
  const target = Number(targetRow?.value ?? 10000) || 0
  const all = (rows ?? []) as unknown as Tx[]

  async function saveSettings() {
    const r = Number(rateInput)
    const t = Number(targetInput)
    if (rateInput && (!(r > 0))) return setMsg('রেট ০-র বেশি হতে হবে।')
    if (targetInput && t < 0) return setMsg('লক্ষ্য ঋণাত্মক হতে পারে না।')
    await db.settings.put({ key: 'usdToBdt', value: r || 0 })
    await db.settings.put({ key: 'monthlyTargetUsd', value: t || 0 })
    setMsg('সংরক্ষিত')
    setTimeout(() => setMsg(''), 2000)
  }

  // USD-তে রূপান্তর; রেট না থাকলে BDT বাদ যায়
  const toUsd = (t: Tx): number | null =>
    t.currency === 'USD' ? t.amount : rate > 0 ? t.amount / rate : null

  function totals(list: Tx[]) {
    let rev = 0, exp = 0, sav = 0, skipped = 0
    const bySource: Record<string, number> = {}
    for (const t of list) {
      const v = toUsd(t)
      if (v === null) { skipped++; continue }
      if (t.type === 'Income') { rev += v; bySource[t.category] = (bySource[t.category] ?? 0) + v }
      else if (t.type === 'Expense') exp += v
      else sav += v
    }
    return { rev, exp, sav, skipped, bySource }
  }

  const inPeriod = (t: Tx) => !month || t.date.startsWith(month)
  const cur = totals(all.filter(inPeriod))

  let growth = 'তুলনা নেই'
  if (month) {
    const prev = format(subMonths(parse(`${month}-01`, 'yyyy-MM-dd', new Date()), 1), 'yyyy-MM')
    const p = totals(all.filter((t) => t.date.startsWith(prev)))
    if (p.rev > 0) {
      const g = ((cur.rev - p.rev) / p.rev) * 100
      growth = `${g >= 0 ? '+' : ''}${g.toFixed(1)}%`
    }
  }
  const targetPct = month && target > 0 ? Math.min(100, (cur.rev / target) * 100) : null

  // শেষ ৬ মাসের ট্রেন্ড
  const base = month ? parse(`${month}-01`, 'yyyy-MM-dd', new Date()) : new Date()
  const trend = Array.from({ length: 6 }, (_, i) => {
    const d = subMonths(base, 5 - i)
    const key = format(d, 'yyyy-MM')
    const t = totals(all.filter((x) => x.date.startsWith(key)))
    return { month: format(d, 'MMM yy'), Revenue: Math.round(t.rev), Expenses: Math.round(t.exp) }
  })
  const sources = Object.entries(cur.bySource)
    .map(([name, v]) => ({ name, USD: Math.round(v) }))
    .sort((a, b) => b.USD - a.USD)

  async function save() {
    if (!form.date) return setError('তারিখ দিন।')
    if (!(form.amount > 0)) return setError('পরিমাণ ০-র বেশি হতে হবে।')
    if (editingId !== null) await db.transactions.update(editingId, form)
    else await db.transactions.add(form)
    setForm(empty())
    setEditingId(null)
    setError('')
  }

  function startEdit(t: Tx) {
    const { id, ...rest } = t
    setForm(rest)
    setEditingId(id ?? null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function remove(id?: number) {
    if (id !== undefined && confirm('মুছে ফেলবেন?')) await db.transactions.delete(id)
  }

  const list = all.filter(inPeriod).sort((a, b) => b.date.localeCompare(a.date))
  const needRate = all.some((t) => t.currency === 'BDT') && rate <= 0
  const color = { Income: 'text-emerald', Expense: 'text-danger', Savings: 'text-sky-400' }

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-neon">Income & Expenses</h2>

      <div className="grid gap-3 rounded-lg border border-border bg-panel p-4 md:grid-cols-4">
        <label className="text-xs text-gray-400">১ USD = কত BDT (নিজে দিন)
          <input type="number" min={0} step="0.01" className={input} value={rateInput}
            onChange={(e) => setRateInput(e.target.value)} />
        </label>
        <label className="text-xs text-gray-400">মাসিক লক্ষ্য (USD)
          <input type="number" min={0} className={input} value={targetInput}
            placeholder="10000" onChange={(e) => setTargetInput(e.target.value)} />
        </label>
        <div className="flex items-end gap-3">
          <button onClick={saveSettings}
            className="rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black">
            সংরক্ষণ
          </button>
          {msg && <span className="text-sm text-neon">{msg}</span>}
        </div>
        <label className="text-xs text-gray-400">মাস
          <input type="month" className={input} value={month}
            onChange={(e) => setMonth(e.target.value)} />
          <button className="mt-1 text-neon underline" onClick={() => setMonth('')}>সব সময় দেখুন</button>
        </label>
      </div>

      {needRate && (
        <p className="rounded-lg border border-danger/50 bg-danger/10 p-3 text-sm text-gray-300">
          BDT এন্ট্রি আছে কিন্তু এক্সচেঞ্জ রেট দেওয়া নেই। রেট না দেওয়া পর্যন্ত BDT এন্ট্রি
          নিচের হিসাবে ধরা হচ্ছে না।
        </p>
      )}
      {cur.skipped > 0 && !needRate && (
        <p className="text-xs text-gray-500">{cur.skipped}টি এন্ট্রি রূপান্তর করা যায়নি।</p>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ['Revenue (আয়)', usd(cur.rev)],
          ['Expenses (খরচ)', usd(cur.exp)],
          ['Net Profit', usd(cur.rev - cur.exp)],
          ['Savings (সঞ্চয়)', usd(cur.sav)],
          ['মাসিক প্রবৃদ্ধি', growth],
          ['লক্ষ্য অর্জন', targetPct === null ? '—' : `${targetPct.toFixed(1)}%`],
        ].map(([l, v]) => (
          <div key={l} className="rounded-lg border border-border bg-panel p-3">
            <p className="text-xs text-gray-400">{l}</p>
            <p className="mt-1 text-lg font-bold text-neon">{v}</p>
          </div>
        ))}
      </div>
      {targetPct !== null && (
        <div className="h-2 overflow-hidden rounded bg-border">
          <div className="h-full bg-neon" style={{ width: `${targetPct}%` }} />
        </div>
      )}
      <p className="text-xs text-gray-500">
        Revenue মোট আয়। Net Profit = আয় − খরচ। Savings আপনার নিজের লেখা সঞ্চয়, এটি
        হিসাব করে বের করা হয় না। সব অঙ্ক USD-তে, BDT আপনার দেওয়া রেটে রূপান্তরিত।
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-border bg-panel p-4">
          <p className="mb-3 text-sm font-semibold">শেষ ৬ মাস (USD)</p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trend}>
                <XAxis dataKey="month" stroke="#AAB5C5" fontSize={11} />
                <YAxis stroke="#AAB5C5" fontSize={11} />
                <Tooltip contentStyle={{ background: '#222B3A', border: '1px solid #354155' }} />
                <Legend />
                <Bar dataKey="Revenue" fill="#28C58A" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Expenses" fill="#EF5B67" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="rounded-lg border border-border bg-panel p-4">
          <p className="mb-3 text-sm font-semibold">আয়ের উৎস (USD)</p>
          {sources.length === 0 ? (
            <p className="text-sm text-gray-500">এই সময়ে কোনো আয় নেই।</p>
          ) : (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sources} layout="vertical">
                  <XAxis type="number" stroke="#AAB5C5" fontSize={11} />
                  <YAxis type="category" dataKey="name" width={110} stroke="#AAB5C5" fontSize={10} />
                  <Tooltip contentStyle={{ background: '#222B3A', border: '1px solid #354155' }} />
                  <Bar dataKey="USD" fill="#28C58A" radius={[0, 3, 3, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-3 rounded-lg border border-border bg-panel p-4">
        <h3 className="font-semibold">{editingId !== null ? 'সম্পাদনা' : 'নতুন লেনদেন'}</h3>
        <div className="grid gap-3 md:grid-cols-3">
          <label className="text-xs text-gray-400">ধরন
            <select className={input} value={form.type}
              onChange={(e) => {
                const t = e.target.value as Tx['type']
                setForm({ ...form, type: t, category: catsFor(t)[0] })
              }}>
              <option value="Income">Income (আয়)</option>
              <option value="Expense">Expense (খরচ)</option>
              <option value="Savings">Savings (সঞ্চয়)</option>
            </select>
          </label>
          <label className="text-xs text-gray-400">ক্যাটাগরি / উৎস
            <select className={input} value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {catsFor(form.type).map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="text-xs text-gray-400">তারিখ
            <input type="date" className={input} value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </label>
          <label className="text-xs text-gray-400">পরিমাণ
            <input type="number" min={0} step="0.01" className={input} value={form.amount}
              onChange={(e) => setForm({ ...form, amount: Number(e.target.value) || 0 })} />
          </label>
          <label className="text-xs text-gray-400">মুদ্রা
            <select className={input} value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value as Tx['currency'] })}>
              <option>USD</option><option>BDT</option>
            </select>
          </label>
          <label className="text-xs text-gray-400">নোট
            <input className={input} value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </label>
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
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
        <h3 className="font-semibold">লেনদেন ({list.length})</h3>
        {rows === undefined && <p className="text-sm text-gray-400">লোড হচ্ছে...</p>}
        {rows && list.length === 0 && (
          <p className="rounded-lg border border-border bg-panel p-4 text-sm text-gray-400">
            এই সময়ে কোনো লেনদেন নেই।
          </p>
        )}
        {list.map((t) => (
          <div key={t.id} className="flex items-start justify-between gap-3 rounded-lg border border-border bg-panel p-3">
            <div className="min-w-0 text-sm">
              <p className="font-semibold">
                <span className={color[t.type]}>{t.type}</span> · {t.category} ·{' '}
                {t.currency === 'USD' ? '$' : '৳'}{t.amount}
              </p>
              <p className="text-xs text-gray-400">{t.date}{t.note && ` · ${t.note}`}</p>
            </div>
            <div className="flex shrink-0 gap-3">
              <button onClick={() => startEdit(t)} aria-label="Edit"><Pencil size={16} /></button>
              <button onClick={() => remove(t.id)} aria-label="Delete" className="text-danger"><Trash2 size={16} /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}