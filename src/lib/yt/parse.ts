import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import JSZip from 'jszip'

export interface RawTable { fileName: string; sheet: string; rows: string[][] }
export interface RawTable { fileName: string; sheet: string; rows: string[][]; modified?: number }

const MAX_BYTES = 50 * 1024 * 1024
const cell = (c: unknown) => String(c ?? '').trim()

function fromJson(name: string, data: unknown): RawTable[] {
  const toTable = (sheet: string, arr: unknown[]): RawTable | null => {
    const objs = arr.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x))
    if (objs.length === 0) return null
    const header = Array.from(new Set(objs.flatMap((o) => Object.keys(o))))
    const val = (v: unknown) => (v && typeof v === 'object' ? JSON.stringify(v) : cell(v))
    return { fileName: name, sheet, rows: [header, ...objs.map((o) => header.map((h) => val(o[h])))] }
  }
  if (Array.isArray(data)) {
    const t = toTable('', data)
    return t ? [t] : []
  }
  if (data && typeof data === 'object') {
    const out: RawTable[] = []
    for (const [k, v] of Object.entries(data)) {
      if (Array.isArray(v)) {
        const t = toTable(k, v)
        if (t) out.push(t)
      }
    }
    if (out.length === 0) {
      const t = toTable('', [data])
      if (t) out.push(t)
    }
    return out
  }
  return []
}

async function fromBuffer(name: string, buf: ArrayBuffer, depth = 0): Promise<RawTable[]> {
  if (buf.byteLength > MAX_BYTES) throw new Error(`${name}: ফাইল ৫০MB-এর বেশি বড়।`)
  const ext = name.split('.').pop()?.toLowerCase()

  if (ext === 'csv') {
    const text = new TextDecoder('utf-8').decode(buf).replace(/^\uFEFF/, '')
    const r = Papa.parse<string[]>(text, { skipEmptyLines: true })
    return [{ fileName: name, sheet: '', rows: r.data.map((row) => row.map(cell)) }]
  }
    if (ext === 'xlsx' || ext === 'xls') {
    const wb = XLSX.read(buf, { type: 'array', cellDates: true })
    return wb.SheetNames.map((n) => ({
      fileName: name,
      sheet: n,
      rows: (XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[n], {
        header: 1, raw: false, defval: '', dateNF: 'yyyy-mm-dd',
      })).map((r) => r.map(cell)),
    }))
  }
  if (ext === 'json') {
    return fromJson(name, JSON.parse(new TextDecoder('utf-8').decode(buf).replace(/^\uFEFF/, '')))
  }
  if (ext === 'zip') {
    if (depth >= 2) return []
    const zip = await JSZip.loadAsync(buf)
    const out: RawTable[] = []
    for (const entry of Object.values(zip.files)) {
      if (entry.dir || entry.name.startsWith('__MACOSX')) continue
      if (!/\.(csv|xlsx|xls|json|zip)$/i.test(entry.name)) continue
      out.push(...(await fromBuffer(`${name}/${entry.name}`, await entry.async('arraybuffer'), depth + 1)))
    }
    return out
  }
  throw new Error(`${name}: অসমর্থিত ফাইল ধরন।`)
}

export async function readFile(file: File): Promise<RawTable[]> {
  const tables = await fromBuffer(file.name, await file.arrayBuffer())
  tables.forEach((t) => { t.modified = file.lastModified })
  return tables
}