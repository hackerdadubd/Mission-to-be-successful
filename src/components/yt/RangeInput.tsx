import { useState } from 'react'
import { isValidIso, maxYear } from '../../lib/yt/normalize'

const input =
  'rounded-lg border border-border bg-bg px-2 py-1.5 text-sm outline-none focus:border-neon'

export default function RangeInput({
  label, onApply, onClear,
}: { label: string; onApply: (a: string, b: string) => void; onClear?: () => void }) {
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [err, setErr] = useState('')

  function apply() {
    if (!isValidIso(a) || !isValidIso(b)) return setErr(`তারিখ বৈধ নয় (বছর ২০০৫–${maxYear()})`)
    if (a > b) return setErr('শুরু শেষের পরে হতে পারে না')
    setErr('')
    onApply(a, b)
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-gray-400">
      {label}
      <input type="date" className={input} value={a} onChange={(e) => setA(e.target.value)} />
      <input type="date" className={input} value={b} onChange={(e) => setB(e.target.value)} />
      <button onClick={apply} className="rounded-lg bg-neon px-3 py-1.5 font-semibold text-black">প্রয়োগ</button>
      {onClear && (
        <button onClick={() => { setA(''); setB(''); setErr(''); onClear() }}
          className="rounded-lg border border-border px-3 py-1.5">সব সময়</button>
      )}
      {err && <span className="text-danger">{err}</span>}
    </div>
  )
}