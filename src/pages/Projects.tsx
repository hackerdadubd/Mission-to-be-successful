import CrudPage, { type Field } from '../components/CrudPage'
import { db } from '../db/db'

const fields: Field[] = [
  { key: 'title', label: 'প্রজেক্টের শিরোনাম', type: 'text', required: true, wide: true },
  { key: 'clientRef', label: 'ক্লায়েন্ট রেফারেন্স (নাম নয়, আইডি/বেনামি)', type: 'text' },
  { key: 'completionDate', label: 'সম্পন্নের তারিখ', type: 'date' },
  { key: 'tech', label: 'ব্যবহৃত প্রযুক্তি', type: 'text' },
  { key: 'problem', label: 'সমস্যা', type: 'textarea' },
  { key: 'solution', label: 'সমাধান', type: 'textarea' },
  { key: 'evidenceUrl', label: 'স্ক্রিনশট/প্রমাণ লিংক', type: 'url' },
  { key: 'projectUrl', label: 'প্রজেক্ট লিংক', type: 'url' },
]

export default function Projects() {
  return (
    <CrudPage
      title="Projects & Portfolio"
      table={db.projects}
      fields={fields}
      defaults={{
        title: '', clientRef: '', completionDate: '', tech: '',
        problem: '', solution: '', evidenceUrl: '', projectUrl: '',
      }}
      heading={(i) => i.title}
      subline={(i) => [i.clientRef, i.completionDate, i.tech].filter(Boolean).join(' · ')}
      sortKey="completionDate"
      summary={(items) => [
        ['মোট প্রজেক্ট', items.length],
        ['প্রমাণ লিংকসহ', items.filter((i) => i.evidenceUrl).length],
      ]}
      notice="ক্লায়েন্টের আসল নাম, ডোমেইন, লগইন বা গোপন তথ্য এখানে রাখবেন না। স্ক্রিনশট দেওয়ার আগে ব্যক্তিগত অংশ ঢেকে নিন এবং ক্লায়েন্টের অনুমতি নিন। এই অ্যাপ পাবলিক সাইট, তাই তথ্য আপনার ব্রাউজারেই থাকে, কিন্তু ব্যাকআপ ফাইল শেয়ার করার সময় সতর্ক থাকুন।"
    />
  )
}