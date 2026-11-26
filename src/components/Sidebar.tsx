import { NavLink } from 'react-router-dom'
import { navItems } from '../lib/nav'

export default function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <aside className="flex h-full w-64 flex-col border-r border-border bg-panel">
      <div className="border-b border-border p-5">
        <h1 className="text-lg font-bold tracking-wider text-neon">HACKER DADU BD</h1>
        <p className="mt-1 text-[10px] tracking-widest text-gray-400">
          LEARN. PRACTICE. EARN. BUILD.
        </p>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        {navItems.map(({ path, label, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            end={path === '/'}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                isActive
                  ? 'bg-neon/10 text-neon'
                  : 'text-gray-300 hover:bg-white/5 hover:text-white'
              }`
            }
          >
            <Icon size={18} />
            {label}
          </NavLink>
        ))}
      </nav>
    </aside>
  )
}