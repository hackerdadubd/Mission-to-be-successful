import { format, subDays } from 'date-fns'

export const todayStr = () => format(new Date(), 'yyyy-MM-dd')

export function fmtMinutes(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  return `${h}h ${m}m`
}

// প্রতিটি লাইন = একটি কাজ
export function countLines(text: string): number {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).length
}

// আজ থেকে পেছনে টানা কত দিন পড়াশোনা হয়েছে
export function calcStreak(dates: string[]): number {
  const set = new Set(dates)
  let day = new Date()
  if (!set.has(format(day, 'yyyy-MM-dd'))) day = subDays(day, 1)
  let streak = 0
  while (set.has(format(day, 'yyyy-MM-dd'))) {
    streak++
    day = subDays(day, 1)
  }
  return streak
}