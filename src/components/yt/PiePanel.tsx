import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts'

export const PIE_COLORS = ['#C69B70', '#6EA8FE', '#E9B45C', '#A78BFA', '#FB923C', '#5CC8C8', '#AAB5C5']
const tip = { background: '#222B3A', border: '1px solid #354155' }
const n2 = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })

export interface Slice { name: string; value: number }

// শীর্ষ N + বাকিগুলো "Other"। শূন্য বা ঋণাত্মক মান বাদ।
export function makeSlices(
  entries: [string, number][],
  topN: number,
  fmt: (s: string) => string = (s) => s,
) {
  const sorted = entries.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
  const total = sorted.reduce((s, [, v]) => s + v, 0)
  const rest = sorted.slice(topN)
  const slices: Slice[] = [
    ...sorted.slice(0, topN).map(([n, v]) => ({ name: fmt(n), value: v })),
    ...(rest.length ? [{ name: 'Other', value: rest.reduce((s, [, v]) => s + v, 0) }] : []),
  ]
  return { slices, total }
}

export default function PiePanel({ slices, total, label }: { slices: Slice[]; total: number; label: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-border bg-bg/40 p-3">
      <p className="text-xs text-gray-400">মোট {label} (নির্বাচিত পরিসরে)</p>
      <p className="text-xl font-bold text-neon">{n2(total)}</p>
      {slices.length === 0 ? (
        <p className="mt-2 text-sm text-gray-500">ভাগ করার মতো ডেটা নেই।</p>
      ) : (
        <>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={slices} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="90%"
                  paddingAngle={1} stroke="#222B3A">
                  {slices.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={tip} formatter={(v) => n2(Number(v))} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 space-y-1">
            {slices.map((s, i) => (
              <div key={i} className="flex items-center justify-between gap-2 text-xs">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                  <span className="truncate">{s.name}</span>
                </span>
                <span className="shrink-0 text-gray-400">
                  {n2(s.value)} · {total > 0 ? ((s.value / total) * 100).toFixed(1) : '0.0'}%
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}