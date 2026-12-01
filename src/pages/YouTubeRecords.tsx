import CrudPage, { type Field } from '../components/CrudPage'
import { db } from '../db/db'

const stages = ['Not started', 'In progress', 'Done']

const fields: Field[] = [
  { key: 'title', label: 'ভিডিওর শিরোনাম', type: 'text', required: true, wide: true },
  { key: 'videoType', label: 'ধরন', type: 'select', options: ['Long-form', 'Short', 'Live', 'Idea only'] },
  { key: 'topic', label: 'টপিক', type: 'text' },
  { key: 'uploadDate', label: 'আপলোডের তারিখ', type: 'date' },
  { key: 'scriptStatus', label: 'স্ক্রিপ্ট', type: 'select', options: stages },
  { key: 'thumbnailStatus', label: 'থাম্বনেইল', type: 'select', options: stages },
  { key: 'editingStatus', label: 'এডিটিং', type: 'select', options: stages },
  { key: 'views', label: 'ভিউ', type: 'number' },
  { key: 'watchHours', label: 'ওয়াচ টাইম (ঘণ্টা)', type: 'number' },
  { key: 'subsGained', label: 'নতুন সাবস্ক্রাইবার', type: 'number' },
  { key: 'ctr', label: 'CTR (%)', type: 'number' },
  { key: 'revenueUsd', label: 'আয় (USD)', type: 'number' },
  { key: 'notes', label: 'পারফরম্যান্স নোট', type: 'textarea' },
]

export default function YouTube() {
  return (
    <CrudPage
      title="YouTube Tracker"
      table={db.videos}
      fields={fields}
      defaults={{
        title: '', videoType: 'Long-form', topic: '', uploadDate: '',
        scriptStatus: 'Not started', thumbnailStatus: 'Not started',
        editingStatus: 'Not started', views: 0, watchHours: 0,
        subsGained: 0, ctr: 0, revenueUsd: 0, notes: '',
      }}
      heading={(i) => i.title}
      subline={(i) =>
        `${i.videoType} · স্ক্রিপ্ট ${i.scriptStatus} · থাম্বনেইল ${i.thumbnailStatus} · এডিট ${i.editingStatus}` +
        (i.uploadDate ? ` · ${i.uploadDate} · ${i.views} ভিউ` : '')}
      sortKey="uploadDate"
      filterKey="videoType"
      summary={(items) => [
        ['মোট ভিডিও/আইডিয়া', items.length],
        ['মোট ভিউ', items.reduce((s, i) => s + Number(i.views || 0), 0)],
        ['নতুন সাবস্ক্রাইবার', items.reduce((s, i) => s + Number(i.subsGained || 0), 0)],
        ['আয় (USD)', `$${items.reduce((s, i) => s + Number(i.revenueUsd || 0), 0)}`],
      ]}
      notice="ভর্তির আগে YouTube কার্যক্রম কম রাখার পরিকল্পনা আপনার। KU-তে ভর্তির পর লক্ষ্য সপ্তাহে ২টি লং-ফর্ম ভিডিও। সব সংখ্যা আপনি YouTube Studio থেকে দেখে নিজে বসাবেন, অ্যাপ আনে না। 'Idea only' ধরনে ভিডিও আইডিয়া জমিয়ে রাখতে পারেন।"
    />
  )
}