import { db, type Routine, type DailyRecord } from '../db/db'
import { todayStr } from './dates'
import { isValidIso } from './yt/normalize'

const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

// শুধু শুরু ও শেষ সময় থেকে; না থাকলে undefined (আন্দাজ করা হয় না)
export function scheduledMinutes(r: Routine): number | undefined {
  if (!r.startTime || !r.endTime) return undefined
  const d = toMin(r.endTime) - toMin(r.startTime)
  return d > 0 ? d : undefined
}

const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay() // টাইমজোনে সরে না

// নির্বাচিত তারিখে রুটিনটি প্রযোজ্য কি না
export function isActiveOn(r: Routine, date: string): { active: boolean; why: string } {
  if (r.startDate && date < r.startDate) return { active: false, why: `শুরু ${r.startDate}` }
  if (r.endDate && date > r.endDate) return { active: false, why: `শেষ হয়েছে ${r.endDate}` }
  if (r.repeat === 'Weekly' && r.startDate && weekday(date) !== weekday(r.startDate)) {
    return { active: false, why: 'সাপ্তাহিক, শুরুর তারিখের বারে নয়' }
  }
  return { active: true, why: '' }
}

// আপনি নিজে লিখেছেন এমন তথ্য আছে কি না (থাকলে নিশ্চিতকরণ ছাড়া মোছা হয় না)
export const hasUserContent = (rec: DailyRecord) =>
  [rec.learned, rec.practiced, rec.mistakes, rec.notes, rec.tomorrowTarget, rec.uncompletedTasks]
    .some((s) => (s ?? '').trim() !== '')

export type CompleteResult = { ok: true; created: boolean } | { ok: false; error: string }

export async function completeRoutine(r: Routine, date: string): Promise<CompleteResult> {
  const id = r.id
  if (id === undefined) return { ok: false, error: 'রুটিন আইডি পাওয়া যায়নি।' }
  if (!isValidIso(date)) return { ok: false, error: 'তারিখ বৈধ নয়।' }
  if (date > todayStr()) return { ok: false, error: 'ভবিষ্যতের তারিখে সম্পন্ন করা যায় না।' }
  const sched = scheduledMinutes(r)
  try {
    return await db.transaction('rw', db.dailyRecords, async (): Promise<CompleteResult> => {
      const ex = await db.dailyRecords.where('[routineId+date]').equals([id, date]).first()
      if (ex) return { ok: true, created: false } // আগেই আছে, দ্বিতীয়বার যোগ হয় না
      await db.dailyRecords.add({
        date,
        subject: r.name,
        topic: r.category,
        plannedMinutes: sched ?? r.plannedMinutes ?? 0,
        actualMinutes: sched ?? 0,
        method: 'Routine',
        learned: '',
        practiced: '',
        completedTasks: r.name,
        uncompletedTasks: '',
        difficulty: 3,
        mistakes: '',
        tomorrowTarget: '',
        notes: '',
        source: 'routine',
        routineId: id,
      })
      return { ok: true, created: true }
    })
  } catch (e) {
    if (e instanceof Error && e.name === 'ConstraintError') return { ok: true, created: false }
    return { ok: false, error: e instanceof Error ? e.message : 'সংরক্ষণ ব্যর্থ হয়েছে।' }
  }
}

export type UncompleteStatus = 'removed' | 'none' | 'needs-confirm'

export async function uncompleteRoutine(r: Routine, date: string, force: boolean): Promise<UncompleteStatus> {
  if (r.id === undefined) return 'none'
  const rec = await db.dailyRecords.where('[routineId+date]').equals([r.id, date]).first()
  if (!rec || rec.id === undefined || rec.source !== 'routine' || rec.routineId !== r.id) return 'none'
  if (!force && hasUserContent(rec)) return 'needs-confirm'
  await db.dailyRecords.delete(rec.id)
  return 'removed'
}

export async function setActualMinutes(recordId: number, minutes: number) {
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440) {
    throw new Error('মিনিট ০–১৪৪০ এর পূর্ণসংখ্যা হতে হবে।')
  }
  await db.dailyRecords.update(recordId, { actualMinutes: minutes })
}