// GitHub Pages ডিপ্লয়ের আগে যাচাই: npm run build চালানোর পর `npm run verify`
// এটি কিছু বদলায় না, git push করে না, শুধু পড়ে ও রিপোর্ট দেয়।
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'
import { execSync } from 'node:child_process'

const EXPECTED_BASE = process.argv[2] || '/Mission-to-be-successful/'
const results = []
const add = (level, msg) => results.push({ level, msg })
const read = (p) => readFileSync(p, 'utf8')

// ---- ১. vite.config.ts-এর base
if (!existsSync('vite.config.ts')) {
  add('FAIL', 'vite.config.ts পাওয়া যায়নি (প্রজেক্ট ফোল্ডারের ভেতর থেকে চালান)')
} else {
  const cfg = read('vite.config.ts')
  const m = /BASE\s*=\s*['"]([^'"]+)['"]/.exec(cfg) || /base:\s*['"]([^'"]+)['"]/.exec(cfg)
  if (!m) add('FAIL', 'vite.config.ts-এ base পাওয়া যায়নি')
  else if (m[1] !== EXPECTED_BASE) add('FAIL', `base "${m[1]}" কিন্তু আশা করা হয়েছিল "${EXPECTED_BASE}"`)
  else add('PASS', `vite.config.ts base = ${m[1]}`)
  add(/VitePWA\s*\(/.test(cfg) ? 'PASS' : 'FAIL', 'vite.config.ts-এ VitePWA প্লাগইন কনফিগার করা আছে')
}

// ---- ২. package.json স্ক্রিপ্ট
if (existsSync('package.json')) {
  const pkg = JSON.parse(read('package.json'))
  const b = pkg.scripts?.build ?? ''
  add(/vite build/.test(b) ? 'PASS' : 'FAIL', `build স্ক্রিপ্ট: "${b}"`)
  add(pkg.devDependencies?.['vite-plugin-pwa'] || pkg.dependencies?.['vite-plugin-pwa']
    ? 'PASS' : 'FAIL', 'vite-plugin-pwa ইনস্টল করা আছে')
}

// ---- ৩. dist আউটপুট
const dist = 'dist'
if (!existsSync(join(dist, 'index.html'))) {
  add('FAIL', 'dist/index.html নেই। আগে npm run build চালান')
} else {
  const html = read(join(dist, 'index.html'))
  const urls = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map((x) => x[1])
  const bad = urls.filter((u) => u.startsWith('/') && !u.startsWith(EXPECTED_BASE))
  add(bad.length === 0 ? 'PASS' : 'FAIL',
    bad.length === 0 ? `index.html-এর ${urls.length}টি লিংক base-সহ` : `base ছাড়া লিংক: ${bad.join(', ')}`)
  const ext = urls.filter((u) => /^https?:\/\//.test(u))
  add(ext.length === 0 ? 'PASS' : 'WARN', ext.length === 0 ? 'index.html-এ কোনো বাইরের URL নেই' : `বাইরের URL: ${ext.join(', ')}`)
  add(/rel="manifest"/.test(html) ? 'PASS' : 'FAIL', 'index.html-এ manifest লিংক আছে')

  // manifest
  const mp = join(dist, 'manifest.webmanifest')
  if (!existsSync(mp)) add('FAIL', 'dist/manifest.webmanifest নেই')
  else {
    const man = JSON.parse(read(mp))
    add(man.start_url === EXPECTED_BASE ? 'PASS' : 'FAIL', `manifest start_url = ${man.start_url}`)
    add(man.scope === EXPECTED_BASE ? 'PASS' : 'FAIL', `manifest scope = ${man.scope}`)
    const icons = man.icons ?? []
    if (icons.length === 0) add('FAIL', 'manifest-এ কোনো আইকন নেই')
    for (const ic of icons) {
      const f = join(dist, ic.src)
      if (!existsSync(f)) { add('FAIL', `আইকন ফাইল নেই: ${ic.src} (public/ ফোল্ডারে বানিয়ে রাখুন)`); continue }
      const buf = readFileSync(f)
      const isPng = buf.length > 24 && buf.slice(1, 4).toString() === 'PNG'
      const [w, h] = ic.sizes.split('x').map(Number)
      const ok = isPng && buf.readUInt32BE(16) === w && buf.readUInt32BE(20) === h
      add(ok ? 'PASS' : 'FAIL', `আইকন ${ic.src} (${ic.sizes})${ok ? '' : ': বৈধ PNG নয় বা মাপ মেলেনি'}`)
    }
  }

  // service worker
  const sw = join(dist, 'sw.js')
  if (!existsSync(sw)) add('FAIL', 'dist/sw.js নেই (অফলাইন সমর্থন কাজ করবে না)')
  else {
    const s = read(sw)
    add(/index\.html/.test(s) ? 'PASS' : 'FAIL', 'sw.js-এ index.html প্রি-ক্যাশ করা হয়েছে')
  }
  const jsFiles = readdirSync(dist).filter((f) => f.endsWith('.js') && f !== 'sw.js')
  const reg = [...jsFiles.map((f) => read(join(dist, f))), ...(existsSync(join(dist, 'assets')) ? readdirSync(join(dist, 'assets')).filter((f) => f.endsWith('.js')).map((f) => read(join(dist, 'assets', f))) : [])]
    .some((c) => c.includes(`${EXPECTED_BASE}sw.js`) || c.includes('serviceWorker'))
  add(reg ? 'PASS' : 'WARN', 'Service Worker নিবন্ধনের কোড পাওয়া গেছে')

  // ছোট ফাইলে লোকাল URL নেই
  for (const f of ['index.html', 'manifest.webmanifest', 'registerSW.js', 'sw.js']) {
    const p = join(dist, f)
    if (existsSync(p) && /localhost|127\.0\.0\.1/.test(read(p))) add('FAIL', `dist/${f}-এ localhost/127.0.0.1 আছে`)
  }
}

// ---- ৪. সোর্স স্ক্যান: গোপন তথ্য ও লোকাল পাথ
const HARD = [
  [/ghp_[A-Za-z0-9]{30,}/, 'GitHub টোকেন'], [/github_pat_[A-Za-z0-9_]{30,}/, 'GitHub PAT'],
  [/AKIA[0-9A-Z]{16}/, 'AWS key'], [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'প্রাইভেট কী'],
  [/\bsk-[A-Za-z0-9]{20,}/, 'API secret key'], [/xox[bap]-[A-Za-z0-9-]{10,}/, 'Slack টোকেন'],
]
const SOFT = [
  [/localhost|127\.0\.0\.1/, 'localhost/127.0.0.1'], [/[A-Za-z]:\\Users\\/, 'লোকাল Windows পাথ'],
  [/(api[_-]?key|secret|passwd|password)\s*[:=]\s*['"][^'"\s]{4,}['"]/i, 'সম্ভাব্য হার্ডকোড গোপন মান'],
]
const SKIP = new Set(['node_modules', 'dist', '.git'])
const TEXT = new Set(['.ts', '.tsx', '.js', '.mjs', '.json', '.html', '.css', '.yml', '.yaml', '.md', '.svg', '.webmanifest'])
function* walk(dir) {
  for (const n of readdirSync(dir)) {
    if (SKIP.has(n)) continue
    const p = join(dir, n)
    if (statSync(p).isDirectory()) yield* walk(p)
    else if (TEXT.has(extname(n)) && n !== 'package-lock.json' && n !== 'verify-deploy.mjs') yield p
  }
}
let hard = 0
const soft = []
for (const root of ['src', 'public', 'scripts', '.github', 'index.html', 'vite.config.ts', 'README.md']) {
  if (!existsSync(root)) continue
  const files = statSync(root).isDirectory() ? [...walk(root)] : [root]
  for (const f of files) {
    const c = read(f)
    for (const [re, label] of HARD) if (re.test(c)) { add('FAIL', `${label} পাওয়া গেছে: ${f}`); hard++ }
    for (const [re, label] of SOFT) if (re.test(c)) soft.push(`${f}: ${label}`)
  }
}
if (hard === 0) add('PASS', 'সোর্সে কোনো টোকেন/প্রাইভেট কী ধরা পড়েনি')
if (soft.length) add('WARN', `নিজে দেখে নিন (ভুয়া সতর্কতাও হতে পারে):\n      ${soft.slice(0, 12).join('\n      ')}`)
else add('PASS', 'সোর্সে localhost বা লোকাল পাথ নেই')

// ---- ৫. git-এ ট্র্যাক করা সংবেদনশীল ফাইল
try {
  const files = execSync('git ls-files', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean)
  const risky = files.filter((f) =>
    /(^|\/)\.env(\.|$)/.test(f) || /backup.*\.json$/i.test(f) || /\.(csv|xlsx|xls|pem|key|pfx)$/i.test(f))
  add(risky.length === 0 ? 'PASS' : 'FAIL',
    risky.length === 0 ? `git-এ ${files.length}টি ফাইল ট্র্যাকড, কোনো ব্যাকআপ/CSV/.env নেই` : `git-এ ট্র্যাক করা ঝুঁকিপূর্ণ ফাইল: ${risky.join(', ')}`)
} catch {
  add('WARN', 'git ls-files চালানো যায়নি (git রিপো নয় বা git ইনস্টল নেই)')
}

// ---- ৬. ডিপ্লয় ওয়ার্কফ্লো ও .gitignore
const wf = '.github/workflows/deploy.yml'
if (!existsSync(wf)) add('WARN', `${wf} নেই (GitHub Actions ডিপ্লয় কনফিগার করা হয়নি)`)
else {
  const y = read(wf)
  add(/actions\/deploy-pages/.test(y) && /npm run build/.test(y) ? 'PASS' : 'FAIL', 'ডিপ্লয় ওয়ার্কফ্লো: build ও deploy-pages আছে')
}
if (existsSync('.gitignore')) {
  const g = read('.gitignore')
  add(/^dist\/?$/m.test(g) && /node_modules/.test(g) ? 'PASS' : 'WARN', '.gitignore-এ dist ও node_modules আছে')
  add(/\.csv/.test(g) && /backup/i.test(g) ? 'PASS' : 'WARN', '.gitignore-এ CSV ও ব্যাকআপ ফাইল বাদ দেওয়া আছে')
} else add('WARN', '.gitignore নেই')

const icon = { PASS: '[ ঠিক ]', WARN: '[ দেখুন ]', FAIL: '[ ভুল ]' }
for (const r of results) console.log(`${icon[r.level]} ${r.msg}`)
const fails = results.filter((r) => r.level === 'FAIL').length
const warns = results.filter((r) => r.level === 'WARN').length
console.log(`\nফলাফল: ${results.length - fails - warns} ঠিক, ${warns} দেখার মতো, ${fails} ভুল`)
console.log(fails ? 'ডিপ্লয়ের আগে ভুলগুলো ঠিক করুন।' : 'কোনো গুরুতর ভুল নেই। (এটি বিল্ড আউটপুটের যাচাই, লাইভ সাইটের নয়।)')
process.exit(fails ? 1 : 0)