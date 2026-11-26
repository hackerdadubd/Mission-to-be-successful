export default function ComingSoon({ title }: { title: string }) {
  return (
    <div>
      <h2 className="text-2xl font-bold text-neon">{title}</h2>
      <p className="mt-3 rounded-lg border border-border bg-panel p-4 text-sm text-gray-400">
        এই মডিউলটি এখনো বানানো হয়নি। পরবর্তী ধাপে যোগ হবে।
      </p>
    </div>
  )
}