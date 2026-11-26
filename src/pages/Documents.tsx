import CrudPage, { type Field } from '../components/CrudPage'
import { db } from '../db/db'

const docTypes = [
  'Passport', 'SSC Certificate', 'HSC Certificate', 'Academic Transcripts',
  'English Test Result', 'Recommendation Letter', 'Statement of Purpose',
  'CV', 'Portfolio', 'Scholarship Application', 'Other',
]
const statuses = ['Not started', 'In progress', 'Ready', 'Submitted', 'Received']

const fields: Field[] = [
  { key: 'name', label: 'ডকুমেন্ট', type: 'select', options: docTypes },
  { key: 'status', label: 'অবস্থা', type: 'select', options: statuses },
  { key: 'deadline', label: 'জমার সময়সীমা', type: 'date' },
  { key: 'issueDate', label: 'ইস্যুর তারিখ', type: 'date' },
  { key: 'expiryDate', label: 'মেয়াদ শেষ (প্রযোজ্য হলে)', type: 'date' },
  { key: 'notes', label: 'নোট (নম্বর বা স্ক্যান নয়)', type: 'textarea' },
]

export default function Documents() {
  return (
    <CrudPage
      title="Scholarship & Documents"
      table={db.documents}
      fields={fields}
      defaults={{
        name: docTypes[0], status: 'Not started',
        deadline: '', issueDate: '', expiryDate: '', notes: '',
      }}
      heading={(i) => i.name}
      subline={(i) =>
        [i.status, i.deadline && `জমা: ${i.deadline}`, i.expiryDate && `মেয়াদ: ${i.expiryDate}`]
          .filter(Boolean).join(' · ')}
      sortKey="deadline"
      filterKey="status"
      summary={(items) => [
        ['মোট ডকুমেন্ট', items.length],
        ['Ready/Submitted', items.filter((i) => ['Ready', 'Submitted', 'Received'].includes(i.status)).length],
        ['এখনো শুরু হয়নি', items.filter((i) => i.status === 'Not started').length],
      ]}
      notice="পাসপোর্ট নম্বর, জন্মনিবন্ধন নম্বর, পাসওয়ার্ড বা ডকুমেন্টের স্ক্যান কপি এখানে রাখবেন না। শুধু অবস্থা ও তারিখ লিখুন। এই সাইট পাবলিক, আর ব্যাকআপ ফাইল শেয়ার করলে নোটও বেরিয়ে যায়। স্কলারশিপে কী কী খরচ কভার হবে (টিউশন, থাকা, স্টাইপেন্ড, বিমা), তা অফিসিয়াল সূত্র থেকে যাচাই করে নোটে লিখুন, আন্দাজ করবেন না।"
    />
  )
}