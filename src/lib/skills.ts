import { normKey, bnDigits, mapHeaders } from './textImport'

export const LEVELS = ['Beginner', 'Elementary', 'Intermediate', 'Advanced', 'Professional']
export const SKILL_STATUSES = ['Not Started', 'In Progress', 'Completed']
export const SK_LIMITS = { cat: 120, name: 120, notes: 2000 }

export type Skill = {
  id?: number
  category: string
  name: string
  currentLevel: string // ফাঁকা = দেওয়া নেই
  targetLevel: string
  hours: number
  lessons: number
  practiceTasks: number
  labs: number
  projectLink: string
  notes: string
  lastPracticed: string
  progress?: number // 0–100, ব্যবহারকারীর দেওয়া; না থাকলে undefined
  status: string // ফাঁকা = দেওয়া নেই
  source?: string
}

const str = (v: unknown) => (typeof v === 'string' ? v : '')
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)

export function normalizeSkill(raw: Record<string, unknown>): Skill {
  const p = raw.progress
  return {
    id: typeof raw.id === 'number' ? raw.id : undefined,
    category: str(raw.category),
    name: str(raw.name),
    currentLevel: str(raw.currentLevel),
    targetLevel: str(raw.targetLevel),
    hours: num(raw.hours),
    lessons: num(raw.lessons),
    practiceTasks: num(raw.practiceTasks),
    labs: num(raw.labs),
    projectLink: str(raw.projectLink),
    notes: str(raw.notes),
    lastPracticed: str(raw.lastPracticed),
    progress: typeof p === 'number' && Number.isFinite(p) ? Math.min(100, Math.max(0, p)) : undefined,
    status: str(raw.status),
    source: str(raw.source) || undefined,
  }
}

export const skillKey = (category: string, name: string) => `${normKey(category)}|${normKey(name)}`

// অগ্রগতি: ব্যবহারকারীর দেওয়া progress, নইলে লেভেল থেকে হিসাব, নইলে কিছুই নয়
export function skillPct(s: Skill): { pct: number; from: 'progress' | 'level' } | null {
  if (s.progress !== undefined) return { pct: s.progress, from: 'progress' }
  const c = LEVELS.indexOf(s.currentLevel)
  const t = LEVELS.indexOf(s.targetLevel)
  if (c < 0 || t < 0) return null
  return { pct: Math.min(100, Math.round(((c + 1) / (t + 1)) * 100)), from: 'level' }
}

// "Skills Learned": শেখার কোনো চিহ্ন আছে (অবস্থা, লেভেল, অগ্রগতি > 0, লেসন বা ঘণ্টা)
export const isLearned = (s: Skill) =>
  s.status === 'In Progress' || s.status === 'Completed' || s.currentLevel !== '' ||
  (s.progress !== undefined && s.progress > 0) || s.lessons > 0 || s.hours > 0

export interface CatSummary {
  name: string; total: number; completed: number; inProgress: number
  avgPct?: number; pctCount: number
}

export function summarizeSkills(skills: Skill[]) {
  const cats = new Map<string, CatSummary & { sum: number }>()
  let learned = 0, inProgress = 0, completed = 0, hours = 0, lessons = 0
  for (const s of skills) {
    if (isLearned(s)) learned++
    if (s.status === 'In Progress') inProgress++
    if (s.status === 'Completed') completed++
    hours += s.hours
    lessons += s.lessons
    const k = normKey(s.category)
    const c = cats.get(k) ?? {
      name: s.category.trim() || 'ক্যাটাগরি নেই', total: 0, completed: 0, inProgress: 0, pctCount: 0, sum: 0,
    }
    c.total++
    if (s.status === 'Completed') c.completed++
    if (s.status === 'In Progress') c.inProgress++
    const p = skillPct(s)
    if (p) { c.sum += p.pct; c.pctCount++ }
    cats.set(k, c)
  }
  const categories: CatSummary[] = [...cats.values()]
    .map(({ sum, ...c }) => ({ ...c, avgPct: c.pctCount ? Math.round(sum / c.pctCount) : undefined }))
    .sort((a, b) => a.name.localeCompare(b.name))
  return { total: skills.length, learned, inProgress, completed, hours, lessons, categories }
}

/* ---------- পুরনো সংস্করণের স্বয়ংক্রিয় ডিফল্ট স্কিল শনাক্তকরণ ---------- */

const CATALOG: Record<string, string[]> = {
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

// pristine = পুরনো সিডের সাথে হুবহু এক (কিছু বদলানো হয়নি); edited = আপনি বদলেছেন; null = ডিফল্ট নয়
export function legacyKind(raw: Record<string, unknown>): 'pristine' | 'edited' | null {
  const cat = str(raw.category)
  const name = str(raw.name)
  if (!CATALOG[cat]?.includes(name)) return null
  const untouched =
    str(raw.currentLevel) === '' && str(raw.targetLevel) === 'Intermediate' &&
    raw.hours === 0 && raw.lessons === 0 && raw.practiceTasks === 0 && raw.labs === 0 &&
    str(raw.projectLink) === '' && str(raw.notes) === '' && str(raw.lastPracticed) === '' &&
    raw.source === undefined && raw.progress === undefined && !str(raw.status)
  return untouched ? 'pristine' : 'edited'
}

/* ---------- ফাইল আমদানির পরিকল্পনা (শুধু হিসাব, ডাটাবেসে কিছু লেখে না) ---------- */

export interface SkillInput { name: string; sheet?: string; rows?: string[][]; text?: string }
export type OpState = 'new' | 'update' | 'skip'

interface Draft {
  ref: string; category: string; name: string
  currentLevel?: string; targetLevel?: string
  progress?: number; lessons?: number; notes?: string; status?: string
}

export interface SkillOp {
  key: string; category: string; name: string
  currentLevel?: string; targetLevel?: string; progress?: number
  lessons?: number; notes?: string; status?: string
  existing?: Skill; state: OpState; changes: string[]
}

const ALIAS: Record<string, string[]> = {
  category: ['category', 'category_name', 'ক্যাটাগরি', 'ক্যাটাগরির নাম', 'বিভাগ'],
  name: ['skill_name', 'skill name', 'skill', 'name', 'স্কিল', 'স্কিলের নাম'],
  currentLevel: ['current_level', 'current level', 'level', 'বর্তমান লেভেল'],
  targetLevel: ['target_level', 'target level', 'লক্ষ্য লেভেল'],
  progress: ['progress', 'progress_percent', 'progress percent', 'অগ্রগতি', 'প্রগ্রেস'],
  lessons: ['completed_lessons', 'completed lessons', 'lessons', 'সম্পন্ন লেসন'],
  notes: ['notes', 'note', 'নোট'],
  status: ['status', 'অবস্থা'],
}

const findLevel = (v: string) => LEVELS.find((l) => normKey(l) === normKey(v))
const findStatus = (v: string) => SKILL_STATUSES.find((l) => normKey(l) === normKey(v))
const short = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n)}…` : s)

type RawRow = {
  category: string; name: string; currentLevel: string; targetLevel: string
  progress: string; lessons: string; notes: string; status: string
}

export function planSkillImport(inputs: SkillInput[], existing: Skill[]) {
  const errors: string[] = []
  const warnings: string[] = []
  const modes = new Set<string>()
  const drafts = new Map<string, Draft>()

  // এক সারি/লাইন যাচাই করে খসড়া বানায়
  const take = (ref: string, r: RawRow) => {
    const category = r.category.trim()
    const name = r.name.trim()
    if (!category) { errors.push(`${ref}: ক্যাটাগরি নেই`); return }
    if (!name) { errors.push(`${ref}: স্কিলের নাম নেই`); return }
    if (category.length > SK_LIMITS.cat) { errors.push(`${ref}: ক্যাটাগরির নাম ${SK_LIMITS.cat} অক্ষরের বেশি`); return }
    if (name.length > SK_LIMITS.name) { errors.push(`${ref}: স্কিলের নাম ${SK_LIMITS.name} অক্ষরের বেশি`); return }
    if (!normKey(category) || !normKey(name)) { errors.push(`${ref}: নামে অক্ষর বা সংখ্যা থাকতে হবে`); return }

    const d: Draft = { ref, category, name }
    const cl = r.currentLevel.trim()
    if (cl) {
      const f = findLevel(cl)
      if (!f) { errors.push(`${ref}: current_level "${cl}" বৈধ নয় (${LEVELS.join(', ')})`); return }
      d.currentLevel = f
    }
    const tl = r.targetLevel.trim()
    if (tl) {
      const f = findLevel(tl)
      if (!f) { errors.push(`${ref}: target_level "${tl}" বৈধ নয় (${LEVELS.join(', ')})`); return }
      d.targetLevel = f
    }
    const pg = bnDigits(r.progress).trim().replace(/%$/, '').trim()
    if (pg) {
      const n = Number(pg)
      if (!/^\d+(\.\d+)?$/.test(pg) || n < 0 || n > 100) { errors.push(`${ref}: progress ০–১০০ এর সংখ্যা হতে হবে ("${r.progress}")`); return }
      d.progress = n
    }
    const ls = bnDigits(r.lessons).trim()
    if (ls) {
      if (!/^\d{1,6}$/.test(ls)) { errors.push(`${ref}: completed_lessons অঋণাত্মক পূর্ণসংখ্যা হতে হবে ("${r.lessons}")`); return }
      d.lessons = Number(ls)
    }
    const st = r.status.trim()
    if (st) {
      const f = findStatus(st)
      if (!f) { errors.push(`${ref}: status "${st}" বৈধ নয় (${SKILL_STATUSES.join(', ')})`); return }
      d.status = f
    }
    const nt = r.notes.trim()
    if (nt) {
      if (nt.length > SK_LIMITS.notes) { errors.push(`${ref}: নোট ${SK_LIMITS.notes} অক্ষরের বেশি`); return }
      d.notes = nt
    }

    const key = skillKey(category, name)
    const prev = drafts.get(key)
    if (!prev) { drafts.set(key, d); return }
    const fields = ['currentLevel', 'targetLevel', 'progress', 'lessons', 'status', 'notes'] as const
    for (const f of fields) {
      const nv = d[f]
      if (nv === undefined) continue
      if (prev[f] === undefined) (prev as unknown as Record<string, unknown>)[f] = nv
      else if (prev[f] !== nv) warnings.push(`${ref}: "${name}"-এর ${f} আগের সারির সাথে মেলেনি, প্রথম মান রাখা হয়েছে`)
    }
  }

  for (const inp of inputs) {
    const where = inp.sheet ? `${inp.sheet} · ` : ''

    if (inp.rows) {
      const rows = inp.rows
      if (rows.length < 2) { warnings.push(`${where}${inp.name}: হেডারের নিচে কোনো সারি নেই, বাদ দেওয়া হয়েছে`); continue }
      const idx = mapHeaders(rows[0], ALIAS)
      if (idx.name === undefined) {
        errors.push(`${where}"skill_name" কলাম পাওয়া যায়নি। প্রথম সারি হেডার হতে হবে। সমর্থিত: category, skill_name, current_level, target_level, progress, completed_lessons, notes, status`)
        continue
      }
      if (idx.category === undefined) {
        errors.push(`${where}"category" কলাম পাওয়া যায়নি। প্রতিটি স্কিলের ক্যাটাগরি দিতে হবে।`)
        continue
      }
      modes.add('টেবিল (CSV/Excel)')
      rows.slice(1).forEach((r, i) => {
        if (r.every((c) => c === '')) return
        const g = (k: string) => (idx[k] === undefined ? '' : (r[idx[k]] ?? '').trim())
        take(`${where}সারি ${i + 2}`, {
          category: g('category'), name: g('name'), currentLevel: g('currentLevel'),
          targetLevel: g('targetLevel'), progress: g('progress'), lessons: g('lessons'),
          notes: g('notes'), status: g('status'),
        })
      })
      continue
    }

    if (inp.text !== undefined) {
      modes.add('টেক্সট (প্রতি লাইনে একটি স্কিল)')
      let cur = ''
      let any = false
      inp.text.split(/\r?\n/).forEach((raw, i) => {
        const line = raw.trim()
        if (!line || line.startsWith('#') || line.startsWith('//')) return
        any = true
        const ref = `${where}লাইন ${i + 1}`
        const h = /^\[(.*)\]$/.exec(line)
        if (h) {
          cur = h[1].trim()
          if (!cur) errors.push(`${ref}: [ক্যাটাগরি] শিরোনাম খালি`)
          return
        }
        const parts = line.split('|').map((p) => p.trim())
        let category = cur
        let name = parts[0]
        const gt = name.indexOf('>')
        if (gt >= 0) { category = name.slice(0, gt).trim(); name = name.slice(gt + 1).trim() }
        take(ref, {
          category, name, currentLevel: parts[1] ?? '', targetLevel: parts[2] ?? '',
          progress: parts[3] ?? '', lessons: '', status: parts[4] ?? '',
          notes: parts.slice(5).join(' | '),
        })
      })
      if (!any) warnings.push(`${where}${inp.name}: ফাইলে কোনো লাইন নেই`)
    }
  }

  const byKey = new Map<string, Skill>()
  existing.forEach((s) => {
    const k = skillKey(s.category, s.name)
    if (!byKey.has(k)) byKey.set(k, s)
  })

  const ops: SkillOp[] = []
  for (const [key, d] of drafts) {
    const ex = byKey.get(key)
    const changes: string[] = []
    const was = (v: string | number | undefined) => (v === undefined || v === '' ? '' : ` (আগে ${v})`)
    if (!ex) {
      if (d.currentLevel) changes.push(`বর্তমান লেভেল: ${d.currentLevel}`)
      if (d.targetLevel) changes.push(`লক্ষ্য লেভেল: ${d.targetLevel}`)
      if (d.progress !== undefined) changes.push(`অগ্রগতি: ${d.progress}%`)
      if (d.lessons !== undefined) changes.push(`সম্পন্ন লেসন: ${d.lessons}`)
      if (d.status) changes.push(`অবস্থা: ${d.status}`)
      if (d.notes) changes.push(`নোট: ${short(d.notes, 80)}`)
    } else {
      if (d.currentLevel && d.currentLevel !== ex.currentLevel) changes.push(`বর্তমান লেভেল: ${d.currentLevel}${was(ex.currentLevel)}`)
      if (d.targetLevel && d.targetLevel !== ex.targetLevel) changes.push(`লক্ষ্য লেভেল: ${d.targetLevel}${was(ex.targetLevel)}`)
      if (d.progress !== undefined && d.progress !== ex.progress) changes.push(`অগ্রগতি: ${d.progress}%${was(ex.progress)}`)
      if (d.lessons !== undefined && d.lessons !== ex.lessons) changes.push(`সম্পন্ন লেসন: ${d.lessons}${was(ex.lessons)}`)
      if (d.status && d.status !== ex.status) changes.push(`অবস্থা: ${d.status}${was(ex.status)}`)
      if (d.notes && !ex.notes.includes(d.notes)) changes.push(`নোট যোগ: ${short(d.notes, 80)}`)
    }
    ops.push({
      key, category: ex?.category ?? d.category, name: ex?.name ?? d.name,
      currentLevel: d.currentLevel, targetLevel: d.targetLevel, progress: d.progress,
      lessons: d.lessons, notes: d.notes, status: d.status, existing: ex,
      state: !ex ? 'new' : changes.length ? 'update' : 'skip', changes,
    })
  }
  return { ops, errors, warnings, modes: [...modes] }
}