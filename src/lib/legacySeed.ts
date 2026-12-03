import type { Plan, MarkRow } from './planTypes'

interface Seed {
  plan: string; name: string; condition: string; target: string
  preferred: string; status: string; marks: MarkRow[]
}

const SEEDS: Seed[] = [
  {
    plan: 'A', name: 'Khulna University (KU)', condition: 'প্রথম পছন্দ',
    target: 'C Unit, লক্ষ্য: Top 100', preferred: 'Law', status: 'প্রস্তুতি চলছে',
    marks: [
      { section: 'MCQ', subject: 'English', marks: 25 },
      { section: 'MCQ', subject: 'Bangla', marks: 20 },
      { section: 'MCQ', subject: 'General Knowledge', marks: 15 },
      { section: 'Written', subject: 'English', marks: 30 },
      { section: 'Written', subject: 'Bangla', marks: 10 },
    ],
  },
  {
    plan: 'B', name: 'Dhaka Central University (DCU)', condition: 'KU-তে কোনো সাবজেক্ট না পেলে',
    target: 'Science Unit', preferred: '', status: 'শুরু হয়নি',
    marks: [
      { section: '', subject: 'Physics', marks: 0 },
      { section: '', subject: 'Chemistry', marks: 0 },
      { section: '', subject: 'Mathematics', marks: 0 },
      { section: '', subject: 'Biology', marks: 0 },
    ],
  },
  {
    plan: 'C', name: 'China Full-Funded Scholarship', condition: 'DCU-তে সুযোগ না পেলে',
    target: 'Intake: September 2027',
    preferred: 'Information Security / Cybersecurity / Chinese Language Program',
    status: 'শুরু হয়নি', marks: [],
  },
  {
    plan: 'D', name: 'Income-Only Backup', condition: 'KU, DCU ও চীন কোনোটিতে না হলে',
    target: 'Full-time freelancing, WordPress Security, agency building',
    preferred: '', status: 'শুরু হয়নি', marks: [],
  },
]

// pristine = সিডের সাথে হুবহু এক (আপনি কিছু বদলাননি); edited = আপনি বদলেছেন
export function legacyKind(p: Plan): 'pristine' | 'edited' | null {
  const s = SEEDS.find((x) => x.plan === p.plan && x.name === p.name)
  if (!s) return null
  const same =
    p.condition === s.condition && p.target === s.target && p.preferred === s.preferred &&
    p.status === s.status && p.notes === '' && JSON.stringify(p.marks) === JSON.stringify(s.marks)
  return same ? 'pristine' : 'edited'
}