import { useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { Menu, X, ShieldCheck } from 'lucide-react'
import Sidebar from './Sidebar'

export default function Layout() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <div className="flex h-screen overflow-hidden">
      {/* ডেস্কটপ ও ট্যাবলেট সাইডবার */}
      <div className="hidden w-64 shrink-0 md:block">
        <Sidebar />
      </div>

      {/* মোবাইল ড্রয়ার */}
      {open && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="নেভিগেশন মেনু">
          <button
            aria-label="মেনু বন্ধ করুন"
            className="absolute inset-0"
            style={{ background: 'rgba(8, 11, 17, 0.72)' }}
            onClick={() => setOpen(false)}
          />
          <div className="relative h-full w-72 max-w-[85vw] shadow-2xl">
            <Sidebar onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-border bg-panel px-3 py-2.5 md:hidden">
          <button
            onClick={() => setOpen(!open)}
            aria-label={open ? 'মেনু বন্ধ করুন' : 'মেনু খুলুন'}
            aria-expanded={open}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-border"
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
          <ShieldCheck size={20} className="text-neon" />
          <span className="font-bold tracking-wider text-neon">HACKER DADU BD</span>
        </header>
        <main className="flex-1 overflow-y-auto p-4 md:p-8">
          <div className="mx-auto w-full max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}