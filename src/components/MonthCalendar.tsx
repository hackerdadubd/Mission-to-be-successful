import { useState } from 'react'
import {
  addMonths, subMonths, startOfMonth, endOfMonth, startOfWeek,
  endOfWeek, eachDayOfInterval, format, isSameMonth,
} from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'

interface Props {
  minutesByDate: Record<string, number>
  selected: string | null
  onSelect: (date: string | null) => void
}

export default function MonthCalendar({ minutesByDate, selected, onSelect }: Props) {
  const [month, setMonth] = useState(new Date())
  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(month)),
    end: endOfWeek(endOfMonth(month)),
  })

  return (
    <div className="rounded-lg border border-border bg-panel p-4">
      <div className="mb-3 flex items-center justify-between">
        <button onClick={() => setMonth(subMonths(month, 1))} aria-label="Previous month">
          <ChevronLeft size={18} />
        </button>
        <span className="text-sm font-semibold">{format(month, 'MMMM yyyy')}</span>
        <button onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month">
          <ChevronRight size={18} />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-gray-400">
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => <div key={d}>{d}</div>)}
      </div>

      <div className="mt-1 grid grid-cols-7 gap-1">
        {days.map((d) => {
          const key = format(d, 'yyyy-MM-dd')
          const mins = minutesByDate[key] ?? 0
          const isSel = selected === key
          return (
            <button
              key={key}
              onClick={() => onSelect(isSel ? null : key)}
              className={`rounded p-1 text-xs transition ${
                isSel ? 'bg-neon text-black'
                : mins > 0 ? 'bg-neon/20 text-neon'
                : 'text-gray-300 hover:bg-white/5'
              } ${isSameMonth(d, month) ? '' : 'opacity-30'}`}
            >
              <div>{format(d, 'd')}</div>
              <div className="h-3 text-[9px]">{mins > 0 ? `${(mins / 60).toFixed(1)}h` : ''}</div>
            </button>
          )
        })}
      </div>
      <p className="mt-2 text-[10px] text-gray-400">
        সবুজ দিন = পড়াশোনা হয়েছে। দিনে ক্লিক করলে সেই দিনের রেকর্ড ফিল্টার হবে।
      </p>
    </div>
  )
}