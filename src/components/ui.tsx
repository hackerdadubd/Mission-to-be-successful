import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { differenceInCalendarDays, parseISO } from 'date-fns'

export const tip = { background: '#0b1220', border: '1px solid #16233a' }

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-panel p-4">
      <p className="text-xs text-gray-400">{title}</p>
      <div className="mt-1">{children}</div>
    </div>
  )
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="font-semibold text-neon">{title}</h3>
      {children}
    </section>
  )
}

export function Empty({ text, to }: { text: string; to?: string }) {
  return (
    <p className="text-sm text-gray-500">
      {text} {to && <Link to={to} className="text-neon underline">খুলুন</Link>}
    </p>
  )
}

export function Progress({ pct }: { pct: number }) {
  return (
    <div className="mt-2 h-2 overflow-hidden rounded bg-border">
      <div className="h-full bg-neon" style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
    </div>
  )
}

export function Loading() {
  return <p className="text-sm text-gray-400">লোড হচ্ছে...</p>
}

export function daysLabel(date: string) {
  const n = differenceInCalendarDays(parseISO(date), new Date())
  return n === 0 ? 'আজ' : n < 0 ? `${-n} দিন আগে` : `${n} দিন বাকি`
}