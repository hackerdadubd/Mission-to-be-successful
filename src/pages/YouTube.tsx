import { useState } from 'react'
import YouTubeRecords from './YouTubeRecords'
import ImportPanel from '../components/yt/ImportPanel'
import AnalyticsView from '../components/yt/AnalyticsView'
import SummaryCard from '../components/yt/SummaryCard'
import DailyCharts from '../components/yt/DailyCharts'
import ExportPanel from '../components/yt/ExportPanel'

type Tab = 'records' | 'import' | 'analytics'

export default function YouTube() {
  const [tab, setTab] = useState<Tab>('analytics')
  const btn = (t: Tab, label: string) => (
    <button
      onClick={() => setTab(t)}
      className={`rounded-lg px-4 py-2 text-sm ${
        tab === t ? 'bg-neon font-semibold text-black' : 'border border-border hover:border-neon'
      }`}
    >
      {label}
    </button>
  )
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {btn('analytics', 'Studio Analytics')}
        {btn('import', 'Studio Import')}
        {btn('records', 'ভিডিও রেকর্ড')}
      </div>
      {tab === 'records' && <YouTubeRecords />}
      {tab === 'import' && <ImportPanel />}
      {tab === 'analytics' && (
        <div className="space-y-6">
          <DailyCharts />
          <ExportPanel />
          <SummaryCard />
          <AnalyticsView />
        </div>
      )}
    </div>
  )
}