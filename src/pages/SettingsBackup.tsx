import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Download, Upload, Trash2, ShieldAlert } from 'lucide-react'
import { db } from '../db/db'
import { download, toCsv } from '../lib/download'
import { todayStr } from '../lib/dates'

const APP = 'hacker-dadu-bd'

export default function SettingsBackup() {
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const counts = useLiveQuery(
    async () =>
      Object.fromEntries(
        await Promise.all(db.tables.map(async (t) => [t.name, await t.count()])),
      ) as Record<string, number>,
    [],
  )
  const last = useLiveQuery(() => db.settings.get('lastBackup'), [])

  function say(ok: string) {
    setErr('')
    setMsg(ok)
  }

  async function exportJson() {
    const tables: Record<string, unknown[]> = {}
    for (const t of db.tables) tables[t.name] = await t.toArray()
    const payload = { app: APP, version: 1, exportedAt: new Date().toISOString(), tables }
    download(`hacker-dadu-backup-${todayStr()}.json`, JSON.stringify(payload, null, 2), 'application/json')
    await db.settings.put({ key: 'lastBackup', value: new Date().toISOString() })
    say('ব্যাকআপ ডাউনলোড হয়েছে। ফাইলটি নিরাপদ জায়গায় রাখুন।')
  }

  async function restore(file: File) {
    try {
      const parsed = JSON.parse(await file.text())
      if (parsed?.app !== APP || typeof parsed.tables !== 'object' || parsed.tables === null) {
        throw new Error('এটি এই অ্যাপের ব্যাকআপ ফাইল নয়।')
      }
      const names = db.tables.map((t) => t.name)
      const entries = Object.entries(parsed.tables).filter(
        ([n, v]) => names.includes(n) && Array.isArray(v),
      ) as [string, unknown[]][]
      if (entries.length === 0) throw new Error('ফাইলে কোনো বৈধ ডেটা পাওয়া যায়নি।')

      const total = entries.reduce((s, [, v]) => s + v.length, 0)
      if (!confirm(`${total}টি রেকর্ড রিস্টোর হবে। এই টেবিলগুলোর বর্তমান ডেটা মুছে যাবে। এগিয়ে যাবেন?`)) return

      await db.transaction('rw', db.tables, async () => {
        for (const [n, rows] of entries) {
          const t = db.table(n)
          await t.clear()
          await t.bulkPut(rows)
        }
      })
      say(`রিস্টোর সম্পন্ন (${total}টি রেকর্ড)।`)
    } catch (e) {
      setMsg('')
      setErr(e instanceof Error ? e.message : 'রিস্টোর ব্যর্থ হয়েছে।')
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function exportCsv(name: string) {
    const rows = (await db.table(name).toArray()) as Record<string, unknown>[]
    if (rows.length === 0) {
      setMsg('')
      return setErr('এই টেবিলে কোনো ডেটা নেই।')
    }
    download(`${name}-${todayStr()}.csv`, toCsv(rows), 'text/csv;charset=utf-8')
    say(`${name}.csv ডাউনলোড হয়েছে।`)
  }

  async function clearAll() {
    if (prompt('সব ডেটা স্থায়ীভাবে মুছে যাবে। নিশ্চিত হলে DELETE লিখুন।') !== 'DELETE') return
    await db.transaction('rw', db.tables, async () => {
      for (const t of db.tables) await t.clear()
    })
    say('সব ডেটা মুছে ফেলা হয়েছে।')
  }

  const lastText = last?.value
    ? new Date(String(last.value)).toLocaleString()
    : 'এখনো কোনো ব্যাকআপ নেওয়া হয়নি'

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-neon">Settings & Backup</h2>

      <div className="flex gap-3 rounded-lg border border-danger/50 bg-danger/10 p-4 text-sm">
        <ShieldAlert className="shrink-0 text-danger" size={20} />
        <p className="text-gray-300">
          আপনার ডেটা শুধু এই ব্রাউজারে আছে। ব্রাউজারের ডেটা মুছলে বা অন্য কম্পিউটারে গেলে সব হারাবে।
          ব্যাকআপ ফাইল এনক্রিপ্টেড নয় এবং এতে আপনার নোটও থাকে। ফাইলটি GitHub repo-তে তুলবেন না,
          আর অন্যকে দেবেন না।
        </p>
      </div>

      <div className="space-y-3 rounded-lg border border-border bg-panel p-4">
        <h3 className="font-semibold">JSON ব্যাকআপ ও রিস্টোর</h3>
        <p className="text-xs text-gray-400">শেষ ব্যাকআপ: {lastText}</p>
        <div className="flex flex-wrap gap-3">
          <button onClick={exportJson}
            className="flex items-center gap-2 rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black">
            <Download size={16} /> ব্যাকআপ ডাউনলোড
          </button>
          <button onClick={() => fileRef.current?.click()}
            className="flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm hover:border-neon">
            <Upload size={16} /> ব্যাকআপ থেকে রিস্টোর
          </button>
          <input ref={fileRef} type="file" accept=".json,application/json" className="hidden"
            onChange={(e) => e.target.files?.[0] && restore(e.target.files[0])} />
        </div>
        {msg && <p className="text-sm text-neon">{msg}</p>}
        {err && <p className="text-sm text-danger">{err}</p>}
      </div>

      <div className="space-y-3 rounded-lg border border-border bg-panel p-4">
        <h3 className="font-semibold">CSV এক্সপোর্ট (প্রতিটি টেবিল আলাদা)</h3>
        <div className="grid gap-2 md:grid-cols-2">
          {db.tables.map((t) => (
            <button key={t.name} onClick={() => exportCsv(t.name)}
              className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm hover:border-neon">
              <span>{t.name}</span>
              <span className="text-xs text-gray-400">{counts?.[t.name] ?? 0} রেকর্ড</span>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3 rounded-lg border border-danger/50 bg-panel p-4">
        <h3 className="font-semibold text-danger">বিপজ্জনক অংশ</h3>
        <p className="text-xs text-gray-400">আগে ব্যাকআপ নিন। এটি ফেরানো যায় না।</p>
        <button onClick={clearAll}
          className="flex items-center gap-2 rounded-lg border border-danger px-4 py-2 text-sm text-danger">
          <Trash2 size={16} /> সব ডেটা মুছুন
        </button>
      </div>
    </div>
  )
}