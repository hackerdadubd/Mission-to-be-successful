$utf8 = New-Object System.Text.UTF8Encoding($false)
$map = [ordered]@{
  '#ff2e4d' = '#E11D48'
  '#8b98a9' = '#9BA7AD'
  '#0b1220' = '#232A38'
  '#16233a' = '#424E5E'
}
Get-ChildItem -Path src -Recurse -Include *.ts,*.tsx | ForEach-Object {
  $p = $_.FullName
  $t = [System.IO.File]::ReadAllText($p)
  $o = $t

  # আয় ও Revenue চার্ট: Emerald
  if ($_.Name -in @('Finance.tsx', 'MoneySection.tsx')) { $t = $t.Replace('#39ff14', '#10B981') }
  if ($_.Name -eq 'Finance.tsx') { $t = $t.Replace("Income: 'text-neon'", "Income: 'text-emerald'") }

  # YouTube দৈনিক চার্টের সিরিজ-প্যালেট (লালকে সতর্কতার জন্য রাখা হলো)
  if ($_.Name -eq 'DailyCharts.tsx') {
    $t = $t -replace "const COLORS = \[[^\]]*\]", "const COLORS = ['#BD987A', '#38BDF8', '#10B981', '#FACC15', '#A78BFA', '#FB923C', '#9BA7AD']"
  }

  # বাকি সব নিওন সবুজ: ব্রোঞ্জ
  $t = $t.Replace('#39ff14', '#BD987A')
  foreach ($k in $map.Keys) { $t = $t.Replace($k, $map[$k]) }

  # সক্রিয় প্ল্যান কার্ডে ব্রোঞ্জ আভা
  $t = $t.Replace("'border-neon' : 'border-border'", "'border-neon active-card' : 'border-border'")

  if ($t -ne $o) { [System.IO.File]::WriteAllText($p, $t, $utf8); Write-Host "updated $($_.Name)" }
}