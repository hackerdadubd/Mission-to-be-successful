import Papa from 'papaparse'

const MAX_BYTES = 2 * 1024 * 1024

export async function readTextFile(file: File): Promise<string> {
  if (file.size > MAX_BYTES) throw new Error('ফাইল ২MB-এর বেশি বড়, ছোট করে দিন।')
  const buf = await file.arrayBuffer()
  const text = new TextDecoder('utf-8').decode(buf).replace(/^\uFEFF/, '')
  if (text.includes('\uFFFD')) {
    throw new Error('ফাইলটি UTF-8 নয়। Excel থেকে "CSV UTF-8" বা Notepad থেকে UTF-8 হিসেবে সেভ করুন।')
  }
  return text
}

const BN = '০১২৩৪৫৬৭৮৯'
export const bnDigits = (s: string) => s.replace(/[০-৯]/g, (d) => String(BN.indexOf(d)))

export const normKey = (s: string) =>
  s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '')

export function parseTable(text: string): string[][] {
  const r = Papa.parse<string[]>(text, { skipEmptyLines: true })
  return r.data.map((row) => row.map((c) => String(c ?? '').trim()))
}

// কলাম-নাম -> ফিল্ডের সূচক
export function mapHeaders(headers: string[], aliases: Record<string, string[]>): Record<string, number> {
  const lookup = new Map<string, string>()
  for (const [field, list] of Object.entries(aliases)) {
    for (const a of list) lookup.set(normKey(a), field)
  }
  const idx: Record<string, number> = {}
  headers.forEach((h, i) => {
    const f = lookup.get(normKey(h))
    if (f && idx[f] === undefined) idx[f] = i
  })
  return idx
}

// "6:30 PM", "18:30", "06.30", বাংলা অঙ্ক -> "HH:mm"
export function parseTime(raw: string): string | undefined {
  const s = bnDigits(raw).trim().toLowerCase().replace('.', ':')
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/.exec(s)
  if (!m) return undefined
  let h = Number(m[1])
  const min = Number(m[2] ?? 0)
  if (min > 59) return undefined
  if (m[3]) {
    if (h < 1 || h > 12) return undefined
    if (m[3] === 'pm' && h < 12) h += 12
    if (m[3] === 'am' && h === 12) h = 0
  } else if (h > 23) return undefined
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
}