import { db, type YtRow } from '../../db/db'
import type { ImportPlan, PlanRow } from './normalize'

export interface Classified {
  add: PlanRow[]
  update: { row: PlanRow; old: YtRow }[]
  unchanged: number
  older: number
}

const changed = (o: Record<string, number>, n: Record<string, number>) =>
  Object.keys(n).some((k) => o[k] !== n[k])

const allRows = (p: ImportPlan) => (p.summary ? [...p.rows, p.summary] : p.rows)

export async function classify(plan: ImportPlan): Promise<Classified> {
  const list = allRows(plan)
  const keys = list.map((r) => r.key)
  const existing = new Map<string, YtRow>()
  for (let i = 0; i < keys.length; i += 500) {
    const part = await db.ytRows.where('key').anyOf(keys.slice(i, i + 500)).toArray()
    part.forEach((r) => { if (!existing.has(r.key)) existing.set(r.key, r) })
  }
  const mod = plan.modified ?? 0
  const out: Classified = { add: [], update: [], unchanged: 0, older: 0 }
  for (const row of list) {
    const old = existing.get(row.key)
    if (!old) out.add.push(row)
    else if (!changed(old.metrics, row.metrics)) out.unchanged++
    else if ((old.srcModified ?? 0) > mod) out.older++
    else out.update.push({ row, old })
  }
  return out
}

export async function commit(plan: ImportPlan) {
  const mod = plan.modified ?? Date.now()
  return db.transaction('rw', db.ytImports, db.ytRows, async () => {
    const c = await classify(plan)
    const base = { added: 0, updated: 0, unchanged: c.unchanged, older: c.older, verified: true }
    if (c.add.length === 0 && c.update.length === 0) return base

    const mapping: Record<string, string> = {}
    plan.headers.forEach((h, i) => { const m = plan.mapping[i]; if (m) mapping[h] = m })
    const importId = await db.ytImports.add({
      fileName: plan.fileName, sheet: plan.sheet, category: plan.category,
      dateFrom: plan.dateFrom, dateTo: plan.dateTo,
      rowCount: c.add.length + c.update.length,
      headers: plan.headers, mapping, unmapped: plan.unmapped,
      importedAt: new Date().toISOString(),
      fileModified: plan.modified, added: c.add.length, updated: c.update.length,
    })
    await db.ytRows.bulkAdd(c.add.map((r) => ({
      importId, category: r.category ?? plan.category, key: r.key, date: r.date,
      dateFrom: r.date || plan.dateFrom, dateTo: r.date || plan.dateTo,
      dims: r.dims, metrics: r.metrics, extra: r.extra, srcModified: mod,
    })))
    await db.ytRows.bulkPut(c.update.map(({ row, old }) => ({
      ...old, importId, srcModified: mod,
      metrics: { ...old.metrics, ...row.metrics },
      dims: { ...old.dims, ...row.dims },
      extra: { ...old.extra, ...row.extra },
    })))
    const stored = await db.ytRows.where('importId').equals(importId).count()
    return { ...base, added: c.add.length, updated: c.update.length,
      verified: stored === c.add.length + c.update.length }
  })
}