import { normKey } from './textImport'

export type MarkRow = { section: string; subject: string; marks: number }

export type Plan = {
  id?: number
  key: string            // পরিচয় চাবি: নামের স্বাভাবিকীকৃত রূপ (নাম বদলালেও স্থির থাকে)
  name: string
  institution: string
  condition: string
  priority?: number      // ছোট সংখ্যা = আগে
  status: string         // ফাঁকা = দেওয়া নেই
  target: string
  preferred: string
  subjects: string
  deadline: string       // YYYY-MM-DD বা ফাঁকা
  requirements: string
  notes: string
  marks: MarkRow[]
  source?: string
  updatedAt?: string
  plan?: string          // শুধু পুরনো (সিড) রেকর্ডে থাকে
}

export const statuses = [
  'শুরু হয়নি', 'প্রস্তুতি চলছে', 'আবেদন করা হয়েছে',
  'ফলাফলের অপেক্ষা', 'ভর্তি নিশ্চিত', 'সুযোগ পাইনি',
]

const str = (v: unknown) => (typeof v === 'string' ? v : '')

export const emptyPlan = (name: string): Plan => ({
  key: normKey(name), name, institution: '', condition: '', status: '', target: '',
  preferred: '', subjects: '', deadline: '', requirements: '', notes: '', marks: [],
})

// পুরনো রেকর্ডে নতুন ফিল্ড না থাকতে পারে, তাই নিরাপদে স্বাভাবিক রূপে আনা হয়
export function normalizePlan(raw: Record<string, unknown>): Plan {
  const marks = Array.isArray(raw.marks)
    ? (raw.marks as Record<string, unknown>[]).map((m) => ({
        section: str(m?.section), subject: str(m?.subject), marks: Number(m?.marks) || 0,
      }))
    : []
  const name = str(raw.name)
  return {
    id: typeof raw.id === 'number' ? raw.id : undefined,
    key: str(raw.key) || normKey(name),
    name,
    institution: str(raw.institution),
    condition: str(raw.condition),
    priority: typeof raw.priority === 'number' ? raw.priority : undefined,
    status: str(raw.status),
    target: str(raw.target),
    preferred: str(raw.preferred),
    subjects: str(raw.subjects),
    deadline: str(raw.deadline),
    requirements: str(raw.requirements),
    notes: str(raw.notes),
    marks,
    source: str(raw.source) || undefined,
    updatedAt: str(raw.updatedAt) || undefined,
    plan: str(raw.plan) || undefined,
  }
}

export const sortPlans = (a: Plan, b: Plan) =>
  (a.priority ?? Infinity) - (b.priority ?? Infinity) || (a.id ?? 0) - (b.id ?? 0)