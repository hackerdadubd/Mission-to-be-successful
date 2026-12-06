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
  // রুটিন থেকে তৈরি রেকর্ড চেনার জন্য (হাতে লেখা রেকর্ডে থাকে না)
  source?: 'routine'
  routineId?: number
}

export interface Routine {
  id?: number
  name: string
  category: string
  startTime: string // HH:mm, ফাইল থেকে এলে ফাঁকা ('') হতে পারে
  endTime: string
  priority: 'Low' | 'Medium' | 'High'
  repeat: 'Daily' | 'Weekly' | 'Custom'
  done: boolean // পুরনো ফিল্ড: এখন আর ব্যবহার হয় না, সম্পন্ন অবস্থা Daily Tracker রেকর্ড থেকে আসে
  group?: string
  plannedMinutes?: number
  startDate?: string
  endDate?: string
  notes?: string
}

export interface GenericItem {
  id?: number
  [key: string]: unknown
}

export interface Setting {
  key: string
  value: unknown
}

export interface YtImport {
  id?: number
  fileName: string
  sheet: string
  category: string
  dateFrom: string
  dateTo: string
  rowCount: number
  headers: string[]
  mapping: Record<string, string>
  unmapped: string[]
  importedAt: string
  fileModified?: number
  added?: number
  updated?: number
}

export interface YtRow {
  id?: number
  importId: number
  category: string
  key: string
  date: string
  dateFrom: string
  dateTo: string
  dims: Record<string, string>
  metrics: Record<string, number>
  extra: Record<string, string>
  srcModified?: number
}

// Business Roadmap ক্যাটাগরি: শুধু ব্যবহারকারীর হাতে বা ফাইল থেকে তৈরি, কোনো ডিফল্ট নেই
export interface RoadmapCategory {
  id?: number
  key: string // নামের স্বাভাবিকীকৃত রূপ (অনন্য), ডুপ্লিকেট ঠেকায়
  name: string
  type: string // ঐচ্ছিক, ফাঁকা হতে পারে
  createdAt: string
  source?: string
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
  ytImports!: Table<YtImport, number>
  ytRows!: Table<YtRow, number>
  roadmapCategories!: Table<RoadmapCategory, number>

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
    this.version(2).stores({
      ytImports: '++id, category, importedAt',
      ytRows: '++id, importId, category, key, date',
    })
    this.version(3).stores({
      dailyRecords: '++id, date, subject, &[routineId+date]',
    })
    // শুধু নতুন টেবিল যোগ: milestones ও অন্য ডেটা অপরিবর্তিত
    this.version(4).stores({
      roadmapCategories: '++id, &key',
    })
  }
}

export const db = new AppDB()