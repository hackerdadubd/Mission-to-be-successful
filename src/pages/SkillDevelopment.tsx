import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronDown, ChevronUp, Trash2, ShieldAlert } from 'lucide-react'
import { db } from '../db/db'
import SkillImport from '../components/SkillImport'
import { normKey } from '../lib/textImport'
import { isValidIso } from '../lib/yt/normalize'
import {
  LEVELS, SKILL_STATUSES, SK_LIMITS, normalizeSkill, skillKey, skillPct,
  summarizeSkills, legacyKind, type Skill,
} from '../lib/skills'

const input =
  'w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-neon'

const blankSkill = (category: string, name: string): Omit<Skill, 'id'> => ({
  category, name, currentLevel: '', targetLevel: '', hours: 0, lessons: 0,
  practiceTasks: 0, labs: 0, projectLink: '', notes: '', lastPracticed: '',
  status: '', source: 'হাতে যোগ',
})

// একই নামের (বড়-ছোট হাত ভিন্ন) ক্যাটাগরি থাকলে প্রথমটির বানান ব্যবহার হয়
const canonicalCategory = (typed: string, all: Skill[]) => {
  const k = normKey(typed)
  return all.find((s) => normKey(s.category) === k)?.category ?? typed.trim()
}

function SkillRow({ s, all, listId }: { s: Skill; all: Skill[]; listId: string }) {
  const [d, setD] = useState<Skill>(s)
  const [open, setOpen] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const info = skillPct(d)

  // ডেটাবেসে স্কিল বদলালে (যেমন ফাইল আমদানি) সারি নতুন মান দেখাবে
  const sig = JSON.stringify(s)
  useEffect(() => {
    setD(s)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig])

  const numField = (k: 'hours' | 'lessons' | 'practiceTasks' | 'labs') =>
    (e: React.ChangeEvent<HTMLInputElement>) =>
      setD({ ...d, [k]: Math.max(0, Number(e.target.value) || 0) })

  async function save() {
    const name = d.name.trim()
    const category = canonicalCategory(d.category, all.filter((x) => x.id !== d.id))
    if (!name) return setErr('স্কিলের নাম দিন।')
    if (!category) return setErr('ক্যাটাগরি দিন।')
    if (name.length > SK_LIMITS.name || category.length > SK_LIMITS.cat) return setErr('নাম অনেক বড়।')
    if (!normKey(name) || !normKey(category)) return setErr('নামে অক্ষর বা সংখ্যা থাকতে হবে।')
    if (d.progress !== undefined && (d.progress < 0 || d.progress > 100)) return setErr('অগ্রগতি ০–১০০ এর মধ্যে হতে হবে।')
    if (d.lastPracticed && !isValidIso(d.lastPracticed)) return setErr('অনুশীলনের তারিখ বৈধ নয় (বছর ২০০৫ থেকে আগামী বছর)।')
    if (d.projectLink && !/^https?:\/\//i.test(d.projectLink)) return setErr('প্রজেক্ট লিংক http:// বা https:// দিয়ে শুরু হতে হবে।')
    if (all.some((x) => x.id !== d.id && skillKey(x.category, x.name) === skillKey(category, name))) {
      return setErr('এই ক্যাটাগরিতে একই নামের স্কিল আগেই আছে।')
    }
    setErr('')
    try {
      await db.skills.put({ ...d, name, category })
    } catch {
      return setErr('সংরক্ষণ ব্যর্থ হয়েছে।')
    }
    setMsg('সংরক্ষিত')
    setTimeout(() => setMsg(''), 1500)
  }

  async function remove() {
    if (s.id !== undefined && confirm(`"${s.name}" মুছে ফেলবেন? শুধু এই স্কিলটি মুছবে।`)) {
      await db.skills.delete(s.id)
    }
  }

  return (
    <div className="rounded-lg border border-border bg-bg p-3">
      <button className="flex w-full items-center justify-between gap-3 text-left"
        onClick={() => setOpen(!open)} aria-expanded={open}>
        <div className="min-w-0">
          <p className="break-words font-semibold">{d.name}</p>
          <p className="text-xs text-gray-400">
            বর্তমান: {d.currentLevel || 'দেওয়া নেই'} → লক্ষ্য: {d.targetLevel || 'দেওয়া নেই'}
            {d.status && ` · ${d.status}`}
            {d.hours > 0 && ` · ${d.hours} ঘণ্টা`}
            {d.lastPracticed && ` · শেষ অনুশীলন ${d.lastPracticed}`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {info && <span className="text-xs text-neon">{info.pct}%{info.from === 'level' ? ' (লেভেল থেকে)' : ''}</span>}
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </div>
      </button>

      {info && (
        <div className="mt-2 h-1.5 overflow-hidden rounded bg-border">
          <div className="h-full bg-neon" style={{ width: `${info.pct}%` }} />
        </div>
      )}

      {open && (
        <div className="mt-3 space-y-3">
          <div className="grid gap-3 md:grid-cols-3">
            <label className="text-xs text-gray-400">স্কিলের নাম
              <input className={input} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
            </label>
            <label className="text-xs text-gray-400">ক্যাটাগরি
              <input className={input} list={listId} value={d.category}
                onChange={(e) => setD({ ...d, category: e.target.value })} />
            </label>
            <label className="text-xs text-gray-400">অবস্থা
              <select className={input} value={d.status} onChange={(e) => setD({ ...d, status: e.target.value })}>
                <option value="">— নির্ধারিত নয় —</option>
                {SKILL_STATUSES.map((l) => <option key={l}>{l}</option>)}
              </select>
            </label>
            <label className="text-xs text-gray-400">বর্তমান লেভেল
              <select className={input} value={d.currentLevel} onChange={(e) => setD({ ...d, currentLevel: e.target.value })}>
                <option value="">— নির্ধারিত নয় —</option>
                {LEVELS.map((l) => <option key={l}>{l}</option>)}
              </select>
            </label>
            <label className="text-xs text-gray-400">লক্ষ্য লেভেল
              <select className={input} value={d.targetLevel} onChange={(e) => setD({ ...d, targetLevel: e.target.value })}>
                <option value="">— নির্ধারিত নয় —</option>
                {LEVELS.map((l) => <option key={l}>{l}</option>)}
              </select>
            </label>
            <label className="text-xs text-gray-400">অগ্রগতি % (ঐচ্ছিক)
              <input type="number" min={0} max={100} className={input}
                value={d.progress ?? ''}
                onChange={(e) => setD({ ...d, progress: e.target.value === '' ? undefined : Number(e.target.value) })} />
            </label>
            <label className="text-xs text-gray-400">শেষ অনুশীলনের তারিখ
              <input type="date" className={input} value={d.lastPracticed}
                onChange={(e) => setD({ ...d, lastPracticed: e.target.value })} />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <label className="text-xs text-gray-400">শেখার ঘণ্টা
              <input type="number" min={0} step="0.5" className={input} value={d.hours} onChange={numField('hours')} />
            </label>
            <label className="text-xs text-gray-400">সম্পন্ন লেসন
              <input type="number" min={0} className={input} value={d.lessons} onChange={numField('lessons')} />
            </label>
            <label className="text-xs text-gray-400">প্র্যাকটিস টাস্ক
              <input type="number" min={0} className={input} value={d.practiceTasks} onChange={numField('practiceTasks')} />
            </label>
            <label className="text-xs text-gray-400">ল্যাব সম্পন্ন
              <input type="number" min={0} className={input} value={d.labs} onChange={numField('labs')} />
            </label>
          </div>

          <label className="block text-xs text-gray-400">প্রজেক্ট লিংক
            <input className={input} placeholder="https://..." value={d.projectLink}
              onChange={(e) => setD({ ...d, projectLink: e.target.value })} />
          </label>
          {/^https?:\/\//i.test(d.projectLink) && (
            <a href={d.projectLink} target="_blank" rel="noreferrer" className="text-xs text-neon underline">লিংক খুলুন</a>
          )}

          <label className="block text-xs text-gray-400">প্রমাণ / নোট
            <textarea rows={3} className={input} value={d.notes} onChange={(e) => setD({ ...d, notes: e.target.value })} />
          </label>

          {err && <p className="text-sm text-danger">{err}</p>}
          <div className="flex items-center gap-3">
            <button onClick={save} className="rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black">
              সংরক্ষণ করুন
            </button>
            <button onClick={remove} className="text-danger" aria-label="স্কিল মুছুন"><Trash2 size={16} /></button>
            {msg && <span className="text-sm text-emerald">{msg}</span>}
          </div>
        </div>
      )}
    </div>
  )
}

export default function SkillDevelopment() {
  const rows = useLiveQuery(() => db.skills.toArray(), [])
  const [cat, setCat] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  const skills = useMemo(() => (rows ?? []).map((r) => normalizeSkill(r)), [rows])
  const sum = useMemo(() => summarizeSkills(skills), [skills])

  const groups = useMemo(() => {
    const g = new Map<string, { name: string; list: Skill[] }>()
    skills.forEach((s) => {
      const k = normKey(s.category)
      const x = g.get(k) ?? { name: s.category.trim() || 'ক্যাটাগরি নেই', list: [] }
      x.list.push(s)
      g.set(k, x)
    })
    return [...g.values()]
      .map((x) => ({ ...x, list: [...x.list].sort((a, b) => a.name.localeCompare(b.name)) }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [skills])
  const categoryNames = groups.map((g) => g.name)

  // পুরনো সংস্করণ নিজে থেকে যে ডিফল্ট স্কিল বসাত তা শনাক্ত করা (মোছা হয় না, শুধু দেখানো)
  const legacy = useMemo(() => {
    const pristine: number[] = []
    let edited = 0
    ;(rows ?? []).forEach((r) => {
      const k = legacyKind(r)
      if (k === 'pristine' && typeof r.id === 'number') pristine.push(r.id)
      else if (k === 'edited') edited++
    })
    return { pristine, edited }
  }, [rows])

  async function add() {
    const n = name.trim()
    const c = canonicalCategory(cat, skills)
    if (!c) return setError('ক্যাটাগরি দিন (নতুন নাম লিখলে নতুন ক্যাটাগরি হবে)।')
    if (!n) return setError('স্কিলের নাম দিন।')
    if (n.length > SK_LIMITS.name || c.length > SK_LIMITS.cat) return setError('নাম অনেক বড়।')
    if (!normKey(n) || !normKey(c)) return setError('নামে অক্ষর বা সংখ্যা থাকতে হবে।')
    if (skills.some((s) => skillKey(s.category, s.name) === skillKey(c, n))) {
      return setError('এই ক্যাটাগরিতে একই নামের স্কিল আগেই আছে।')
    }
    try {
      await db.skills.add(blankSkill(c, n))
    } catch {
      return setError('সংরক্ষণ ব্যর্থ হয়েছে।')
    }
    setName(''); setError('')
  }

  async function removeLegacy() {
    if (legacy.pristine.length === 0) return
    if (!confirm(`${legacy.pristine.length}টি অপরিবর্তিত ডিফল্ট স্কিল মুছবেন? (আপনার বদলানো, হাতে যোগ করা ও আমদানি করা স্কিল থাকবে)`)) return
    await db.skills.bulkDelete(legacy.pristine)
  }

  const loading = rows === undefined
  const stats: [string, number][] = [
    ['মোট স্কিল', sum.total],
    ['Skills Learned', sum.learned],
    ['In Progress', sum.inProgress],
    ['Completed', sum.completed],
  ]

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-neon">Skill Development</h2>
        <p className="text-sm text-gray-400">
          স্কিল ও ক্যাটাগরি শুধু আপনার হাতে দেওয়া বা ফাইল থেকে আমদানি করা তথ্য থেকে আসে। লেভেল ও অবস্থা শুধু আপনি বদলাতে পারবেন।
        </p>
      </div>

      <div className="flex gap-3 rounded-lg border border-danger/50 bg-danger/10 p-4 text-sm">
        <ShieldAlert className="shrink-0 text-danger" size={20} />
        <div>
          <p className="font-semibold text-danger">অনুমোদিত অনুশীলন ও দায়িত্বশীল প্রকাশ</p>
          <p className="mt-1 text-gray-300">
            শুধু নিজের ল্যাব (VirtualBox), TryHackMe-এর মতো বৈধ প্ল্যাটফর্ম, অথবা লিখিত অনুমতি আছে এমন সিস্টেমে টেস্ট করুন।
            অনুমতি ছাড়া কোনো ওয়েবসাইট স্ক্যান বা টেস্ট করা বেআইনি। দুর্বলতা পেলে মালিককে দায়িত্বের সাথে জানান, প্রকাশ্যে ছড়াবেন না।
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map(([l, v]) => (
          <div key={l} className="rounded-lg border border-border bg-panel p-3">
            <p className="text-xs text-gray-400">{l}</p>
            <p className="mt-1 text-lg font-bold text-neon">{v}</p>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-gray-500">
        Skills Learned = অবস্থা In Progress/Completed, বা লেভেল/অগ্রগতি/লেসন/ঘণ্টার কোনো তথ্য আছে এমন স্কিল। Completed শুধু আপনার দেওয়া অবস্থা থেকে গোনা হয়।
      </p>

      {(legacy.pristine.length > 0 || legacy.edited > 0) && (
        <div className="space-y-2 rounded-lg border border-warning/50 bg-warning/10 p-4 text-sm">
          <p className="font-semibold text-warning">পুরনো সংস্করণের ডিফল্ট স্কিল পাওয়া গেছে</p>
          <p className="text-gray-300">
            অ্যাপের আগের সংস্করণ নিজে থেকে কিছু স্কিল (Linux, Python, TCP/IP ইত্যাদি) বসাত। {legacy.pristine.length}টি এখনো
            হুবহু ডিফল্ট অবস্থায় (কোনো তথ্য দেননি), {legacy.edited}টিতে আপনি তথ্য দিয়েছেন। আমি কিছু নিজে মুছিনি।
          </p>
          {legacy.pristine.length > 0 && (
            <button onClick={removeLegacy} className="rounded-lg border border-warning px-3 py-1.5 text-warning">
              অপরিবর্তিত {legacy.pristine.length}টি ডিফল্ট স্কিল সরান
            </button>
          )}
          {legacy.edited > 0 && (
            <p className="text-xs text-gray-400">যেগুলোতে আপনি তথ্য দিয়েছেন সেগুলো থাকবে। চাইলে স্কিল খুলে নিজে মুছুন।</p>
          )}
        </div>
      )}

      <SkillImport />

      <div className="space-y-3 rounded-lg border border-border bg-panel p-4">
        <h3 className="font-semibold">নতুন স্কিল যোগ করুন</h3>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-xs text-gray-400">ক্যাটাগরি (নতুন নাম লিখলে নতুন ক্যাটাগরি তৈরি হয়)
            <input className={input} list="skill-categories" value={cat} onChange={(e) => setCat(e.target.value)} />
          </label>
          <label className="text-xs text-gray-400">স্কিলের নাম
            <input className={input} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        </div>
        <datalist id="skill-categories">
          {categoryNames.map((c) => <option key={c} value={c} />)}
        </datalist>
        {error && <p className="text-sm text-danger">{error}</p>}
        <button onClick={add} className="rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black">যোগ করুন</button>
      </div>

      {loading && <p className="text-sm text-gray-400">লোড হচ্ছে...</p>}
      {!loading && skills.length === 0 && (
        <div className="rounded-lg border border-border bg-panel p-6 text-center text-sm text-gray-400">
          এখনো কোনো Skill যোগ করা হয়নি। CSV, Excel অথবা Text File Import করে শুরু করুন।
        </div>
      )}

      {groups.map((g) => {
        const cs = sum.categories.find((c) => normKey(c.name) === normKey(g.name))
        return (
          <div key={g.name} className="space-y-2 rounded-lg border border-border bg-panel p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-semibold text-neon">{g.name}</h3>
              <p className="text-xs text-gray-400">
                {g.list.length}টি স্কিল
                {cs && cs.avgPct !== undefined && ` · গড় অগ্রগতি ${cs.avgPct}% (${cs.pctCount}টির তথ্য)`}
              </p>
            </div>
            {g.list.map((s) => <SkillRow key={s.id} s={s} all={skills} listId="skill-categories" />)}
          </div>
        )
      })}
    </div>
  )
}