/* eslint-disable @typescript-eslint/no-explicit-any */
import { useLiveQuery } from 'dexie-react-hooks'
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { format, subMonths } from 'date-fns'
import { db } from '../../db/db'
import { Card, Section, Empty, Loading, tip } from '../ui'

type R = Record<string, any>

export default function MoneySection() {
  const tx = useLiveQuery(() => db.transactions.toArray(), [])
  const clients = useLiveQuery(() => db.clients.toArray(), [])
  const rateRow = useLiveQuery(() => db.settings.get('usdToBdt'), [])

  if (!tx || !clients) return <Section title="Freelancing & Business Analytics"><Loading /></Section>

  const rate = Number(rateRow?.value) || 0
  const list = tx as unknown as R[]
  const cl = clients as unknown as R[]
  const usd = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
  const bdt = (n: number) => (rate > 0 ? `≈ ৳${Math.round(n * rate).toLocaleString('en-US')}` : '')
  const conv = (t: R): number | null =>
    t.currency === 'USD' ? t.amount : rate > 0 ? t.amount / rate : null

  const total = (type: string, prefix = '') =>
    list.filter((t) => t.type === type && t.date.startsWith(prefix))
      .reduce((s, t) => s + (conv(t) ?? 0), 0)
  const skipped = list.filter((t) => conv(t) === null).length

  const mKey = format(new Date(), 'yyyy-MM')
  const revMonth = total('Income', mKey)
  const revAll = total('Income')
  const expAll = total('Expense')
  const savAll = total('Savings')

  const chart = Array.from({ length: 6 }, (_, i) => {
    const d = subMonths(new Date(), 5 - i)
    const k = format(d, 'yyyy-MM')
    return { month: format(d, 'MMM yy'), Revenue: Math.round(total('Income', k)), Expenses: Math.round(total('Expense', k)) }
  })

  const active = cl.filter((c) => ['Quoted', 'In progress'].includes(c.status)).length
  const completed = cl.filter((c) => ['Delivered', 'Paid'].includes(c.status)).length

  const money = (label: string, v: number) => (
    <Card title={label}>
      <p className="text-xl font-bold text-neon">{usd(v)}</p>
      <p className="text-xs text-gray-500">{bdt(v)}</p>
    </Card>
  )

  return (
    <Section title="Freelancing & Business Analytics">
      {skipped > 0 && (
        <p className="rounded-lg border border-danger/50 bg-danger/10 p-3 text-sm text-gray-300">
          {skipped}টি BDT এন্ট্রি হিসাবে ধরা হয়নি, কারণ এক্সচেঞ্জ রেট দেওয়া নেই (Income & Expenses পেজে দিন)।
        </p>
      )}
      <div className="grid grid-cols-3 gap-3">
        <Card title="মোট অর্ডার (CRM এন্ট্রি)"><p className="text-xl font-bold text-neon">{cl.length}</p></Card>
        <Card title="চলমান (Quoted/In progress)"><p className="text-xl font-bold text-neon">{active}</p></Card>
        <Card title="সম্পন্ন (Delivered/Paid)"><p className="text-xl font-bold text-neon">{completed}</p></Card>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {money('এই মাসের Revenue', revMonth)}
        {money('মোট Revenue', revAll)}
        {money('মোট Expenses', expAll)}
        {money('Net Profit (Revenue − Expenses)', revAll - expAll)}
        {money('Savings (আপনার লেখা)', savAll)}
      </div>
      <div className="rounded-lg border border-border bg-panel p-4">
        <p className="mb-3 text-sm font-semibold">শেষ ৬ মাস: Revenue বনাম Expenses (USD)</p>
        {list.length === 0 ? (
          <Empty text="কোনো লেনদেন নেই।" to="/finance" />
        ) : (
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart}>
                <XAxis dataKey="month" stroke="#8b98a9" fontSize={11} />
                <YAxis stroke="#8b98a9" fontSize={11} />
                <Tooltip contentStyle={tip} />
                <Legend />
                <Bar dataKey="Revenue" fill="#39ff14" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Expenses" fill="#ff2e4d" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </Section>
  )
}