import CrudPage, { type Field } from '../components/CrudPage'
import { db } from '../db/db'

const areas = [
  'Agency: Milestone', 'Agency: Client acquisition', 'Agency: Team',
  'Agency: Service development', 'Agency: Brand',
  'School: Course development', 'School: Curriculum', 'School: Practical labs',
  'School: Instructors', 'School: Online platform', 'School: Physical campus',
  'School: International expansion',
]

const fields: Field[] = [
  { key: 'title', label: 'মাইলস্টোন / কাজ', type: 'text', required: true, wide: true },
  { key: 'area', label: 'ক্ষেত্র', type: 'select', options: areas },
  { key: 'status', label: 'অবস্থা', type: 'select', options: ['Idea', 'Planned', 'In progress', 'Done'] },
  { key: 'targetDate', label: 'লক্ষ্য তারিখ', type: 'date' },
  { key: 'notes', label: 'নোট', type: 'textarea' },
]

export default function Business() {
  return (
    <CrudPage
      title="Business Roadmap"
      table={db.milestones}
      fields={fields}
      defaults={{ title: '', area: areas[0], status: 'Idea', targetDate: '', notes: '' }}
      heading={(i) => i.title}
      subline={(i) => [i.area, i.status, i.targetDate].filter(Boolean).join(' · ')}
      sortKey="targetDate"
      filterKey="area"
      summary={(items) => [
        ['মোট মাইলস্টোন', items.length],
        ['Agency', items.filter((i) => String(i.area).startsWith('Agency')).length],
        ['School', items.filter((i) => String(i.area).startsWith('School')).length],
        ['Done', items.filter((i) => i.status === 'Done').length],
      ]}
      notice="International Cybersecurity Agency ও Hybrid Cybersecurity School আপনার দীর্ঘমেয়াদি লক্ষ্য, এখনো থাকা ব্যবসা নয়। এখানে ছোট, মাপা যায় এমন ধাপ লিখুন (যেমন 'প্রথম ৩ জন Paid ক্লায়েন্ট')। 'Done' শুধু তখনই করুন যখন সত্যিই হয়ে গেছে।"
    />
  )
}