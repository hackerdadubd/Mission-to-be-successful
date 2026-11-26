import type { ReactElement } from 'react'
import { HashRouter, Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
import ComingSoon from './pages/ComingSoon'
import Dashboard from './pages/Dashboard'
import DailyTracker from './pages/DailyTracker'
import RoutineManager from './pages/RoutineManager'
import EducationPlans from './pages/EducationPlans'
import AdmissionTracker from './pages/AdmissionTracker'
import SkillDevelopment from './pages/SkillDevelopment'
import LabsTracker from './pages/LabsTracker'
import Projects from './pages/Projects'
import Freelancing from './pages/Freelancing'
import Finance from './pages/Finance'
import YouTube from './pages/YouTube'
import Documents from './pages/Documents'
import Business from './pages/Business'
import Reports from './pages/Reports'
import SettingsBackup from './pages/SettingsBackup'
import { navItems } from './lib/nav'

const pages: Record<string, ReactElement> = {
  '/': <Dashboard />,
  '/daily': <DailyTracker />,
  '/routine': <RoutineManager />,
  '/education': <EducationPlans />,
  '/admission': <AdmissionTracker />,
  '/skills': <SkillDevelopment />,
  '/labs': <LabsTracker />,
  '/projects': <Projects />,
  '/freelancing': <Freelancing />,
  '/finance': <Finance />,
  '/youtube': <YouTube />,
  '/documents': <Documents />,
  '/business': <Business />,
  '/reports': <Reports />,
  '/settings': <SettingsBackup />,
}

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          {navItems.map(({ path, label }) => (
            <Route
              key={path}
              path={path}
              element={pages[path] ?? <ComingSoon title={label} />}
            />
          ))}
        </Route>
      </Routes>
    </HashRouter>
  )
}