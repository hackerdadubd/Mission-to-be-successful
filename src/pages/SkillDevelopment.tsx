import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronDown, ChevronUp, Trash2, ShieldAlert } from 'lucide-react'
import { db } from '../db/db'

type Skill = {
  id?: number
  category: string
  name: string
  currentLevel: string // '' = অনির্ধারিত
  targetLevel: string
  hours: number
  lessons: number
  practiceTasks: number
  labs: number
  projectLink: string
  notes: string
  lastPracticed: string
}

const levels = ['Beginner', 'Elementary', 'Intermediate', 'Advanced', 'Professional']

const catalog: Record<string, string[]> = {
  'Operating Systems': ['Linux', 'Kali Linux', 'Parrot OS', 'VirtualBox'],
  Networking: ['TCP/IP', 'DNS', 'HTTP/HTTPS', 'Ports and Protocols', 'Network Scanning'],
  Programming: ['Python', 'Bash', 'JavaScript fundamentals'],
  'Web Security': [
    'OWASP Top 10', 'SQL Injection', 'XSS', 'Authentication Security',
    'Access Control', 'File Upload Security', 'Security Testing',
  ],
  'WordPress Security': [
    'Malware Detection', 'Malware Removal', 'Website Recovery',
    'WordPress Hardening', 'Plugin Vulnerability Assessment', 'Security Maintenance',
  ],
  'Practical Learning': [
    'TryHackMe', 'VirtualBox Labs', 'Personal Projects',
    'Authorized Security Testing', 'Bug Bounty',
  ],
}

const seed: Skill[] = Object.entries(catalog).flatMap(([category, names]) =>
  names.map((name) => ({
    category, name, currentLevel: '', targetLevel: 'Intermediate',
    hours: 0, lessons: 0, practiceTasks: 0, labs: 0,
    projectLink: '', notes: '', lastPracticed: '',
  })),
)

const input =
  'w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-neon'

function progress(cur: string, tgt: string) {
  const c = levels.indexOf(cur)
  const t = levels.indexOf(tgt)
  if (c < 0 || t < 0) return null
  return Math.min(100, Math.round(((c + 1) / (t + 1)) * 100))
}

function SkillRow({ s }: { s: Skill }) {
  const [d, setD] = useState<Skill>(s)
  const [open, setOpen] = useState(false)
  const [msg, setMsg] = useState('')
  const pct = progress(d.currentLevel, d.targetLevel)

  const num = (k: keyof Skill) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setD({ ...d, [k]: Math.max(0, Number(e.target.value) || 0) })

  async function save() {
    await db.skills.put(d)
    setMsg('সংরক্ষিত')
    setTimeout(() => setMsg(''), 1500)
  }

  async function remove() {
    if (s.id !== undefined && confirm(`"${s.name}" মুছে ফেলবেন?`)) {
      await db.skills.delete(s.id)
    }
  }

  return (
    <div className="rounded-lg border border-border bg-bg p-3">
      <button className="flex w-full items-center justify-between gap-3 text-left"
        onClick={() => setOpen(!open)}>
        <div className="min-w-0">
          <p className="font-semibold">{d.name}</p>
          <p className="text-xs text-gray-400">
            বর্তমান: {d.currentLevel || 'অনির্ধারিত'} → লক্ষ্য: {d.targetLevel || '—'}
            {' · '}{d.hours} ঘণ্টা
            {d.lastPracticed && ` · শেষ অনুশীলন ${d.lastPracticed}`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {pct !== null && <span className="text-xs text-neon">{pct}%</span>}
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </div>
      </button>

      {pct !== null && (
        <div className="mt-2 h-1.5 overflow-hidden rounded bg-border">
          <div className="h-full bg-neon" style={{ width: `${pct}%` }} />
        </div>
      )}

      {open && (
        <div className="mt-3 space-y-3">
          <div className="grid gap-3 md:grid-cols-3">
            <label className="text-xs text-gray-400">বর্তমান লেভেল
              <select className={input} value={d.currentLevel}
                onChange={(e) => setD({ ...d, currentLevel: e.target.value })}>
                <option value="">অনির্ধারিত</option>
                {levels.map((l) => <option key={l}>{l}</option>)}
              </select>
            </label>
            <label className="text-xs text-gray-400">লক্ষ্য লেভেল
              <select className={input} value={d.targetLevel}
                onChange={(e) => setD({ ...d, targetLevel: e.target.value })}>
                {levels.map((l) => <option key={l}>{l}</option>)}
              </select>
            </label>
            <label className="text-xs text-gray-400">শেষ অনুশীলনের তারিখ
              <input type="date" className={input} value={d.lastPracticed}
                onChange={(e) => setD({ ...d, lastPracticed: e.target.value })} />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <label className="text-xs text-gray-400">শেখার ঘণ্টা
              <input type="number" min={0} step="0.5" className={input}
                value={d.hours} onChange={num('hours')} />
            </label>
            <label className="text-xs text-gray-400">সম্পন্ন লেসন
              <input type="number" min={0} className={input}
                value={d.lessons} onChange={num('lessons')} />
            </label>
            <label className="text-xs text-gray-400">প্র্যাকটিস টাস্ক
              <input type="number" min={0} className={input}
                value={d.practiceTasks} onChange={num('practiceTasks')} />
            </label>
            <label className="text-xs text-gray-400">ল্যাব সম্পন্ন
              <input type="number" min={0} className={input}
                value={d.labs} onChange={num('labs')} />
            </label>
          </div>

          <label className="block text-xs text-gray-400">প্রজেক্ট লিংক
            <input className={input} placeholder="https://..." value={d.projectLink}
              onChange={(e) => setD({ ...d, projectLink: e.target.value })} />
          </label>
          {d.projectLink.startsWith('http') && (
            <a href={d.projectLink} target="_blank" rel="noreferrer"
              className="text-xs text-neon underline">লিংক খুলুন</a>
          )}

          <label className="block text-xs text-gray-400">প্রমাণ / নোট
            <textarea rows={3} className={input} value={d.notes}
              onChange={(e) => setD({ ...d, notes: e.target.value })} />
          </label>

          <div className="flex items-center gap-3">
            <button onClick={save}
              className="rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black">
              সংরক্ষণ করুন
            </button>
            <button onClick={remove} className="text-danger" aria-label="Delete">
              <Trash2 size={16} />
            </button>
            {msg && <span className="text-sm text-neon">{msg}</span>}
          </div>
        </div>
      )}
    </div>
  )
}

export default function SkillDevelopment() {
  const rows = useLiveQuery(() => db.skills.toArray(), [])
  const [name, setName] = useState('')
  const [category, setCategory] = useState(Object.keys(catalog)[0])
  const [error, setError] = useState('')

  // প্রথমবার স্কিল তালিকা বসানো (ট্রানজাকশনে, তাই দুবার বসবে না)
  useEffect(() => {
    db.transaction('rw', db.skills, async () => {
      if ((await db.skills.count()) === 0) await db.skills.bulkAdd(seed)
    })
  }, [])

  const skills = (rows ?? []) as unknown as Skill[]

  async function addCustom() {
    if (!name.trim()) {
      setError('স্কিলের নাম দিন।')
      return
    }
    await db.skills.add({
      category, name: name.trim(), currentLevel: '', targetLevel: 'Intermediate',
      hours: 0, lessons: 0, practiceTasks: 0, labs: 0,
      projectLink: '', notes: '', lastPracticed: '',
    })
    setName('')
    setError('')
  }

  const categories = Array.from(new Set([...Object.keys(catalog), ...skills.map((s) => s.category)]))
  const totalHours = skills.reduce((s, k) => s + (k.hours || 0), 0)
  const rated = skills.filter((s) => s.currentLevel).length

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-neon">Skill Development</h2>
        <p className="text-sm text-gray-400">
          লেভেল শুধু আপনি নিজে বদলাতে পারবেন। অ্যাপ কখনো স্কিল "সম্পন্ন" করে না।
        </p>
      </div>

      <div className="flex gap-3 rounded-lg border border-danger/50 bg-danger/10 p-4 text-sm">
        <ShieldAlert className="shrink-0 text-danger" size={20} />
        <div>
          <p className="font-semibold text-danger">অনুমোদিত অনুশীলন ও দায়িত্বশীল প্রকাশ</p>
          <p className="mt-1 text-gray-300">
            শুধু নিজের ল্যাব (VirtualBox), TryHackMe-এর মতো বৈধ প্ল্যাটফর্ম, অথবা
            লিখিত অনুমতি আছে এমন সিস্টেমে টেস্ট করুন। অনুমতি ছাড়া কোনো ওয়েবসাইট
            স্ক্যান বা টেস্ট করা বেআইনি। দুর্বলতা পেলে মালিককে দায়িত্বের সাথে
            জানান, প্রকাশ্যে ছড়াবেন না।
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-lg border border-border bg-panel p-3">
          <p className="text-xs text-gray-400">মোট স্কিল</p>
          <p className="text-lg font-bold text-neon">{skills.length}</p>
        </div>
        <div className="rounded-lg border border-border bg-panel p-3">
          <p className="text-xs text-gray-400">লেভেল দেওয়া</p>
          <p className="text-lg font-bold text-neon">{rated}/{skills.length}</p>
        </div>
        <div className="rounded-lg border border-border bg-panel p-3">
          <p className="text-xs text-gray-400">মোট শেখার ঘণ্টা</p>
          <p className="text-lg font-bold text-neon">{totalHours}</p>
        </div>
      </div>

      {rows === undefined && <p className="text-sm text-gray-400">লোড হচ্ছে...</p>}

      {categories.map((cat) => {
        const list = skills.filter((s) => s.category === cat)
        if (list.length === 0) return null
        return (
          <div key={cat} className="space-y-2 rounded-lg border border-border bg-panel p-4">
            <h3 className="font-semibold text-neon">{cat}</h3>
            {list.map((s) => <SkillRow key={s.id} s={s} />)}
          </div>
        )
      })}

      <div className="space-y-3 rounded-lg border border-border bg-panel p-4">
        <h3 className="font-semibold">নতুন স্কিল যোগ করুন</h3>
        <div className="grid gap-3 md:grid-cols-2">
          <input className={input} placeholder="স্কিলের নাম" value={name}
            onChange={(e) => setName(e.target.value)} />
          <select className={input} value={category}
            onChange={(e) => setCategory(e.target.value)}>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <button onClick={addCustom}
          className="rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black">
          যোগ করুন
        </button>
      </div>
    </div>
  )
}