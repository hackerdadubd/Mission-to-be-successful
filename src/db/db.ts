import Dexie, { type Table } from 'dexie'

export interface DailyRecord {
  id?: number
  date: string // YYYY-MM-DD
  subject: string
  topic: string
  plannedMinutes: number
  actualMinutes: number
  method: string
  learned: string
  practiced: string
  completedTasks: string
  uncompletedTasks: string
  difficulty: number // 1-5
  mistakes: string
  tomorrowTarget: string
  notes: string
}

export interface Routine {
  id?: number
  name: string
  category: string
  startTime: string // HH:mm
  endTime: string
  priority: 'Low' | 'Medium' | 'High'
  repeat: 'Daily' | 'Weekly' | 'Custom'
  done: boolean
}

// পরের ধাপে এই টেবিলগুলোর নির্দিষ্ট ফিল্ড যোগ হবে
export interface GenericItem {
  id?: number
  [key: string]: unknown
}

export interface Setting {
  key: string
  value: unknown
}

class AppDB extends Dexie {
  dailyRecords!: Table<DailyRecord, number>
  routines!: Table<Routine, number>
  educationPlans!: Table<GenericItem, number>
  admissions!: Table<GenericItem, number>
  skills!: Table<GenericItem, number>
  labs!: Table<GenericItem, number>
  projects!: Table<GenericItem, number>
  clients!: Table<GenericItem, number>
  transactions!: Table<GenericItem, number>
  videos!: Table<GenericItem, number>
  documents!: Table<GenericItem, number>
  milestones!: Table<GenericItem, number>
  settings!: Table<Setting, string>

  constructor() {
    super('HackerDaduBD')
    this.version(1).stores({
      dailyRecords: '++id, date, subject',
      routines: '++id, category, priority',
      educationPlans: '++id, plan, status',
      admissions: '++id, university, deadline',
      skills: '++id, category, level',
      labs: '++id, platform, status, completedDate',
      projects: '++id, completionDate',
      clients: '++id, status, inquiryDate',
      transactions: '++id, date, type, category',
      videos: '++id, status, uploadDate',
      documents: '++id, status, deadline',
      milestones: '++id, area, status',
      settings: 'key',
    })
  }
}

export const db = new AppDB()