import CrudPage, { type Field } from '../components/CrudPage'
import { db } from '../db/db'

const services = [
  'WordPress Malware Removal', 'Website Cleanup', 'Website Recovery',
  'WordPress Hardening', 'Security Maintenance', 'Vulnerability Assessment',
]
const statuses = ['Inquiry', 'Quoted', 'In progress', 'Delivered', 'Paid', 'Cancelled']

const fields: Field[] = [
  { key: 'clientRef', label: 'ক্লায়েন্ট আইডি/বেনামি নাম', type: 'text', required: true },
  { key: 'service', label: 'সার্ভিস', type: 'select', options: services },
  { key: 'status', label: 'প্রজেক্ট অবস্থা', type: 'select', options: statuses },
  { key: 'inquiryDate', label: 'ইনকোয়ারির তারিখ', type: 'date' },
  { key: 'deliveryDate', label: 'ডেলিভারির তারিখ', type: 'date' },
  { key: 'currency', label: 'মুদ্রা', type: 'select', options: ['USD', 'BDT'] },
  { key: 'quotedPrice', label: 'কোট করা মূল্য', type: 'number' },
  { key: 'finalPayment', label: 'চূড়ান্ত পেমেন্ট', type: 'number' },
  { key: 'repeatClient', label: 'রিপিট ক্লায়েন্ট?', type: 'select', options: ['No', 'Yes'] },
  { key: 'feedback', label: 'ক্লায়েন্টের ফিডব্যাক', type: 'textarea' },
  { key: 'notes', label: 'নোট', type: 'textarea' },
]

export default function Freelancing() {
  return (
    <CrudPage
      title="Freelancing CRM"
      table={db.clients}
      fields={fields}
      defaults={{
        clientRef: '', service: services[0], status: 'Inquiry',
        inquiryDate: '', deliveryDate: '', currency: 'USD',
        quotedPrice: 0, finalPayment: 0, repeatClient: 'No',
        feedback: '', notes: '',
      }}
      heading={(i) => `${i.clientRef} · ${i.service}`}
      subline={(i) =>
        `${i.status} · কোট ${i.quotedPrice} ${i.currency} · পেমেন্ট ${i.finalPayment} ${i.currency}` +
        (i.repeatClient === 'Yes' ? ' · রিপিট' : '')}
      sortKey="inquiryDate"
      filterKey="status"
      summary={(items) => {
        const paid = items.filter((i) => i.status === 'Paid')
        const sum = (cur: string) =>
          paid.filter((i) => i.currency === cur)
            .reduce((s, i) => s + Number(i.finalPayment || 0), 0)
        return [
          ['মোট ইনকোয়ারি', items.length],
          ['Paid প্রজেক্ট', paid.length],
          ['আয় (USD)', `$${sum('USD')}`],
          ['আয় (BDT)', `৳${sum('BDT')}`],
        ]
      }}
      notice="ক্লায়েন্টের আসল নাম, ইমেইল, ওয়েবসাইট লগইন বা পাসওয়ার্ড এখানে রাখবেন না, শুধু আইডি বা বেনামি নাম দিন। আয় শুধু যেসব এন্ট্রির অবস্থা 'Paid' সেগুলোই গোনা হয়। Fiverr-এর ফি বা ট্যাক্স এখানে বাদ যায় না, তাই এটি নিট মুনাফা নয়।"
    />
  )
}