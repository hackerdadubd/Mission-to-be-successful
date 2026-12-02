import { NavLink } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { navItems, type NavItem } from '../lib/nav'

const groups: { title: string; paths: string[] }[] = [
  { title: '', paths: ['/'] },
  { title: 'LEARN', paths: ['/daily', '/routine', '/education', '/admission', '/documents'] },
  { title: 'PRACTICE', paths: ['/skills', '/labs', '/projects'] },
  { title: 'EARN', paths: ['/freelancing', '/finance', '/youtube'] },
  { title: 'BUILD', paths: ['/business', '/reports'] },
  { title: 'SYSTEM', paths: ['/settings'] },
]

const byPath = new Map(navItems.map((i) => [i.path, i]))
const known = new Set(groups.flatMap((g) => g.paths))
const extra = navItems.filter((i) => !known.has(i.path))
const allGroups = extra.length
  ? [...groups, { title: 'MORE', paths: extra.map((i) => i.path) }]
  : groups

export default function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <aside className="flex h-full w-full flex-col border-r border-border bg-panel">
      <div className="flex items-center gap-3 border-b border-border px-5 py-5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-bg text-neon">
          <ShieldCheck size={22} />
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-base font-bold tracking-wider text-neon">HACKER DADU BD</h1>
          <p className="mt-0.5 text-[10px] tracking-widest text-gray-400">
            LEARN. PRACTICE. EARN. BUILD.
          </p>
        </div>
      </div>

      <nav aria-label="প্রধান নেভিগেশন" className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
        {allGroups.map((g) => {
          const items = g.paths
            .map((p) => byPath.get(p))
            .filter((x): x is NavItem => !!x)
          if (items.length === 0) return null
          return (
            <div key={g.title || 'main'}>
              {g.title && (
                <p className="mb-1 px-3 text-[10px] font-semibold tracking-[0.2em] text-gray-500">
                  {g.title}
                </p>
              )}
              <div className="space-y-0.5">
                {items.map(({ path, label, icon: Icon }) => (
                  <NavLink
                    key={path}
                    to={path}
                    end={path === '/'}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg border-l-2 px-3 py-2 text-sm transition ${
                        isActive
                          ? 'border-neon bg-neon/10 font-semibold text-neon'
                          : 'border-transparent text-gray-300 hover:bg-white/5 hover:text-white'
                      }`
                    }
                  >
                    <Icon size={18} className="shrink-0" />
                    <span className="truncate">{label}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          )
        })}
      </nav>

      <div className="border-t border-border px-5 py-3 text-[10px] leading-relaxed text-gray-500">
        ডেটা শুধু এই ডিভাইসের ব্রাউজারে থাকে। নিয়মিত ব্যাকআপ নিন।
      </div>
    </aside>
  )
}