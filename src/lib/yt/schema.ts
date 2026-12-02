export type FieldKind = 'dim' | 'date' | 'num' | 'duration'
export interface FieldDef { label: string; kind: FieldKind; aliases: string[] }

// Bengali বর্ণের চিহ্নও (\p{M}) রাখা হয়
export const norm = (s: string) =>
  s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '')

export const FIELDS: Record<string, FieldDef> = {
  date: { label: 'Date', kind: 'date', aliases: ['date', 'day', 'তারিখ'] },
  publishDate: { label: 'Publish date', kind: 'date',
    aliases: ['video publish time', 'video publish date', 'publish date', 'published'] },
  videoId: { label: 'Video ID', kind: 'dim', aliases: ['video id', 'content'] },
  title: { label: 'Video title', kind: 'dim', aliases: ['video title', 'title', 'content title', 'শিরোনাম'] },
  videoType: { label: 'Video type', kind: 'dim', aliases: ['content type', 'video type'] },
  trafficSource: { label: 'Traffic source', kind: 'dim', aliases: ['traffic source', 'traffic source type'] },
  searchTerm: { label: 'Search term', kind: 'dim', aliases: ['search term', 'search terms', 'youtube search'] },
  device: { label: 'Device type', kind: 'dim', aliases: ['device type', 'device'] },
  country: { label: 'Geography', kind: 'dim', aliases: ['geography', 'country', 'country/region'] },
  age: { label: 'Age', kind: 'dim', aliases: ['viewer age', 'age', 'age group'] },
  gender: { label: 'Gender', kind: 'dim', aliases: ['viewer gender', 'gender'] },
  viewerType: { label: 'New / returning', kind: 'dim', aliases: ['new and returning viewers', 'viewer type'] },
  subscribedStatus: { label: 'Subscribed status', kind: 'dim', aliases: ['subscription status', 'subscribed status'] },

  views: { label: 'Views', kind: 'num', aliases: ['views', 'ভিউ'] },
  watchHours: { label: 'Watch time (hours)', kind: 'num', aliases: ['watch time (hours)', 'watch time hours'] },
  avgViewDuration: { label: 'Average view duration', kind: 'duration',
    aliases: ['average view duration', 'avg view duration'] },
  avgPctViewed: { label: 'Average % viewed', kind: 'num',
    aliases: ['average percentage viewed', 'average view percentage'] },
  likes: { label: 'Likes', kind: 'num', aliases: ['likes'] },
  dislikes: { label: 'Dislikes', kind: 'num', aliases: ['dislikes'] },
  comments: { label: 'Comments', kind: 'num', aliases: ['comments', 'comments added'] },
  shares: { label: 'Shares', kind: 'num', aliases: ['shares'] },
  subsGained: { label: 'Subscribers gained', kind: 'num', aliases: ['subscribers gained'] },
  subsLost: { label: 'Subscribers lost', kind: 'num', aliases: ['subscribers lost'] },
  subsNet: { label: 'Subscribers (net)', kind: 'num', aliases: ['subscribers'] },
  impressions: { label: 'Impressions', kind: 'num', aliases: ['impressions', 'thumbnail impressions', 'ইমপ্রেশন'] },
  ctr: { label: 'Impressions CTR (%)', kind: 'num',
    aliases: ['impressions click-through rate', 'click-through rate', 'thumbnail click-through rate', 'ctr'] },
  revenue: { label: 'Estimated revenue', kind: 'num',
    aliases: ['estimated revenue', 'your estimated revenue', 'estimated revenue (usd)',
      'your estimated revenue (usd)', 'revenue'] },
  rpm: { label: 'RPM', kind: 'num', aliases: ['rpm', 'rpm (usd)'] },
  cpm: { label: 'CPM', kind: 'num', aliases: ['cpm', 'cpm (usd)', 'playback-based cpm'] },
  adImpressions: { label: 'Ad impressions', kind: 'num', aliases: ['ad impressions'] },
  monetizedPlaybacks: { label: 'Monetized playbacks', kind: 'num', aliases: ['monetized playbacks'] },
  uniqueViewers: { label: 'Unique viewers', kind: 'num', aliases: ['unique viewers'] },
  returningViewers: { label: 'Returning viewers', kind: 'num', aliases: ['returning viewers'] },
  newViewers: { label: 'New viewers', kind: 'num', aliases: ['new viewers'] },
  viewerPct: { label: 'Viewer share (%)', kind: 'num', aliases: ['viewer percentage'] },
  videoLength: { label: 'Video length', kind: 'duration', aliases: ['duration', 'video length'] },
    engagedViews: { label: 'Engaged views', kind: 'num', aliases: ['engaged views'] },
  stayedToWatch: { label: 'Stayed to watch (%)', kind: 'num', aliases: ['stayed to watch'] },
  uniqueReach: { label: 'Unique reach', kind: 'num', aliases: ['unique reach'] },
  viewsCoViewed: { label: 'Views (co-viewed)', kind: 'num', aliases: ['views (co-viewed)'] },
  avgViewsPerViewer: { label: 'Average views per viewer', kind: 'num', aliases: ['average views per viewer'] },
  casualViewers: { label: 'Casual viewers', kind: 'num', aliases: ['casual viewers'] },
  regularViewers: { label: 'Regular viewers', kind: 'num', aliases: ['regular viewers'] },
  likesRatio: { label: 'Likes (vs. dislikes) (%)', kind: 'num', aliases: ['likes (vs. dislikes) (%)'] },
  playlistWatchHours: { label: 'Playlist watch time (hours)', kind: 'num', aliases: ['playlist watch time (hours)'] },
  viewsFromPlaylist: { label: 'Views from playlist', kind: 'num', aliases: ['views from playlist'] },
  viewsPerPlaylistStart: { label: 'Views per playlist start', kind: 'num', aliases: ['views per playlist start'] },
  postSubscribers: { label: 'Post subscribers', kind: 'num', aliases: ['post subscribers'] },
  realtimeViews: { label: 'Realtime views', kind: 'num',
    aliases: ['realtime views', 'views last 48 hours', 'views last 60 minutes'] },
}

export const ALIAS = new Map<string, string>()
for (const [field, def] of Object.entries(FIELDS)) {
  for (const a of def.aliases) ALIAS.set(norm(a), field)
}

// ডুপ্লিকেট-চাবিতে যে ডাইমেনশনগুলো ব্যবহার হয় (ক্রম গুরুত্বপূর্ণ)
export const KEY_DIMS = [
  'videoId', 'title', 'videoType', 'trafficSource', 'searchTerm', 'device',
  'country', 'age', 'gender', 'viewerType', 'subscribedStatus',
]

export const CATEGORY_LABELS: Record<string, string> = {
  realtime: 'Realtime (স্ন্যাপশট)',
  search_terms: 'Search terms',
  traffic_source: 'Traffic sources',
  device: 'Device type',
  geography: 'Geography',
  demographics: 'Age / Gender',
  audience_type: 'New vs returning / Subscribers',
  video_performance: 'Video performance',
  channel_daily: 'Channel overview (দৈনিক)',
  totals: 'Totals (সামারি)',
  channel_summary: 'Channel-মোট সামারি (Total সারি)',
  unknown: 'শনাক্ত করা যায়নি',
}
for (const k of Object.keys(CATEGORY_LABELS)) {
  if (!k.endsWith('_daily')) CATEGORY_LABELS[`${k}_daily`] = `${CATEGORY_LABELS[k]} · দৈনিক`
}