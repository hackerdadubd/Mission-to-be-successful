import {
  LayoutDashboard, CalendarCheck, ListChecks, GraduationCap, ClipboardList,
  Shield, Terminal, FolderKanban, Briefcase, Wallet, Video, FileText,
  Rocket, BarChart3, Settings, type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  path: string
  label: string
  icon: LucideIcon
}

export const navItems: NavItem[] = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/daily', label: 'Daily Tracker', icon: CalendarCheck },
  { path: '/routine', label: 'Routine Manager', icon: ListChecks },
  { path: '/education', label: 'Education Plans', icon: GraduationCap },
  { path: '/admission', label: 'Admission Tracker', icon: ClipboardList },
  { path: '/skills', label: 'Skill Development', icon: Shield },
  { path: '/labs', label: 'TryHackMe & Labs', icon: Terminal },
  { path: '/projects', label: 'Projects & Portfolio', icon: FolderKanban },
  { path: '/freelancing', label: 'Freelancing CRM', icon: Briefcase },
  { path: '/finance', label: 'Income & Expenses', icon: Wallet },
  { path: '/youtube', label: 'YouTube Tracker', icon: Video },
  { path: '/documents', label: 'Scholarship & Documents', icon: FileText },
  { path: '/business', label: 'Business Roadmap', icon: Rocket },
  { path: '/reports', label: 'Reports', icon: BarChart3 },
  { path: '/settings', label: 'Settings & Backup', icon: Settings },
]