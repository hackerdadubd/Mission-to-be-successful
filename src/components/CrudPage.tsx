/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Pencil, Trash2, ShieldAlert } from 'lucide-react'
import type { Table } from 'dexie'
import type { GenericItem } from '../db/db'

export type Field = {
  key: string
  label: string
  type: 'text' | 'textarea' | 'number' | 'date' | 'select' | 'url'
  options?: string[]
  required?: boolean
  wide?: boolean
}

type Item = { id?: number; [k: string]: any }

interface Props {
  title: string
  table: Table<GenericItem, number>
  fields: Field[]
  defaults: Record<string, string | number>
  heading: (i: Item) => string
  subline: (i: Item) => string
  sortKey: string
  filterKey?: string
  summary?: (items: Item[]) => [string, string | number][]
  notice?: string
}

const input =
  'w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-neon'

export default function CrudPage({
  title, table, fields, defaults, heading, subline,
  sortKey, filterKey, summary, notice,
}: Props) {
  const rows = useLiveQuery(() => table.toArray(), [table])
  const [form, setForm] = useState<Record<string, any>>({ ...defaults })
  const [editingId, setEditingId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')

  const all = (rows ?? []) as Item[]
  const filterField = fields.find((f) => f.key === filterKey)

  function reset() {
    setForm({ ...defaults })
    setEditingId(null)
    setError('')
  }

  async function save() {
    const missing = fields.find((f) => f.required && !String(form[f.key] ?? '').trim())
    if (missing) return setError(`"${missing.label}" দিতে হবে।`)
    const neg = fields.find((f) => f.type === 'number' && Number(form[f.key]) < 0)
    if (neg) return setError(`"${neg.label}" ঋণাত্মক হতে পারে না।`)
    if (editingId !== null) await table.update(editingId, form)
    else await table.add(form)
    reset()
  }

  function startEdit(item: Item) {
    const { id, ...rest } = item
    setForm(rest)
    setEditingId(id ?? null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function remove(id?: number) {
    if (id !== undefined && confirm('মুছে ফেলবেন?')) await table.delete(id)
  }

  const q = search.trim().toLowerCase()
  const shown = all
    .filter((i) => !filterKey || !filter || i[filterKey] === filter)
    .filter((i) => !q || Object.values(i).join(' ').toLowerCase().includes(q))
    .sort((a, b) => String(b[sortKey] ?? '').localeCompare(String(a[sortKey] ?? '')))

  const stats = summary ? summary(all) : []

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-neon">{title}</h2>

      {notice && (
        <div className="flex gap-3 rounded-lg border border-danger/50 bg-danger/10 p-4 text-sm">
          <ShieldAlert className="shrink-0 text-danger" size={20} />
          <p className="text-gray-300">{notice}</p>
        </div>
      )}

      {stats.length > 0 && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {stats.map(([label, value]) => (
            <div key={label} className="rounded-lg border border-border bg-panel p-3">
              <p className="text-xs text-gray-400">{label}</p>
              <p className="mt-1 text-lg font-bold text-neon">{value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-3 rounded-lg border border-border bg-panel p-4">
        <h3 className="font-semibold">{editingId !== null ? 'সম্পাদনা' : 'নতুন এন্ট্রি'}</h3>
        <div className="grid gap-3 md:grid-cols-3">
          {fields.map((f) => (
            <label key={f.key}
              className={`text-xs text-gray-400 ${f.type === 'textarea' || f.wide ? 'md:col-span-3' : ''}`}>
              {f.label}{f.required && ' *'}
              {f.type === 'textarea' ? (
                <textarea rows={3} className={input} value={form[f.key] ?? ''}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
              ) : f.type === 'select' ? (
                <select className={input} value={form[f.key] ?? ''}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}>
                  {f.options?.map((o) => <option key={o}>{o}</option>)}
                </select>
              ) : (
                <input className={input} min={f.type === 'number' ? 0 : undefined}
                  type={f.type === 'url' ? 'text' : f.type}
                  placeholder={f.type === 'url' ? 'https://...' : undefined}
                  value={form[f.key] ?? ''}
                  onChange={(e) => setForm({
                    ...form,
                    [f.key]: f.type === 'number' ? Number(e.target.value) || 0 : e.target.value,
                  })} />
              )}
            </label>
          ))}
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex gap-2">
          <button onClick={save}
            className="rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black">
            {editingId !== null ? 'আপডেট করুন' : 'সংরক্ষণ করুন'}
          </button>
          {editingId !== null && (
            <button onClick={reset} className="rounded-lg border border-border px-4 py-2 text-sm">
              বাতিল
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="font-semibold">এন্ট্রি ({shown.length}/{all.length})</h3>
        <div className="grid gap-2 md:grid-cols-2">
          <input className={input} placeholder="সার্চ..." value={search}
            onChange={(e) => setSearch(e.target.value)} />
          {filterField && (
            <select className={input} value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">সব ({filterField.label})</option>
              {filterField.options?.map((o) => <option key={o}>{o}</option>)}
            </select>
          )}
        </div>
        {rows === undefined && <p className="text-sm text-gray-400">লোড হচ্ছে...</p>}
        {rows && shown.length === 0 && (
          <p className="rounded-lg border border-border bg-panel p-4 text-sm text-gray-400">
            কোনো এন্ট্রি নেই।
          </p>
        )}
        {shown.map((item) => (
          <div key={item.id}
            className="flex items-start justify-between gap-3 rounded-lg border border-border bg-panel p-3">
            <div className="min-w-0 text-sm">
              <p className="font-semibold">{heading(item)}</p>
              <p className="text-xs text-gray-400">{subline(item)}</p>
              {fields.filter((f) => f.type === 'url' && String(item[f.key] ?? '').startsWith('http'))
                .map((f) => (
                  <a key={f.key} href={item[f.key]} target="_blank" rel="noreferrer"
                    className="mr-3 text-xs text-neon underline">{f.label}</a>
                ))}
            </div>
            <div className="flex shrink-0 gap-3">
              <button onClick={() => startEdit(item)} aria-label="Edit"><Pencil size={16} /></button>
              <button onClick={() => remove(item.id)} aria-label="Delete" className="text-danger">
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}