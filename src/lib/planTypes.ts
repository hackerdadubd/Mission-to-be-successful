export type PlanKey = 'A' | 'B' | 'C' | 'D'
export type MarkRow = { section: string; subject: string; marks: number }
export type Plan = {
  id?: number
  plan: PlanKey
  name: string
  condition: string
  target: string
  preferred: string
  status: string
  notes: string
  marks: MarkRow[]
}

export const statuses = [
  'শুরু হয়নি', 'প্রস্তুতি চলছে', 'আবেদন করা হয়েছে',
  'ফলাফলের অপেক্ষা', 'ভর্তি নিশ্চিত', 'সুযোগ পাইনি',
]