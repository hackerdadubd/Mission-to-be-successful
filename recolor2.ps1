$utf8 = New-Object System.Text.UTF8Encoding($false)
$map = [ordered]@{
  '#BD987A' = '#C69B70'
  '#232A38' = '#222B3A'
  '#424E5E' = '#354155'
  '#9BA7AD' = '#AAB5C5'
  '#10B981' = '#28C58A'
  '#E11D48' = '#EF5B67'
  '#E2E8F0' = '#F1F5F9'
  '#FACC15' = '#E9B45C'
}
Get-ChildItem -Path src -Recurse -Include *.ts,*.tsx | ForEach-Object {
  $p = $_.FullName
  $t = [System.IO.File]::ReadAllText($p)
  $o = $t

  # Pie/চার্টের প্যালেট: সবুজ ও লাল বাদ (সবুজ শুধু ইতিবাচক, লাল শুধু বিপজ্জনক)
  if ($_.Name -eq 'PiePanel.tsx') {
    $t = [regex]::Replace($t, "export const PIE_COLORS = \[[^\]]*\]", "export const PIE_COLORS = ['#C69B70', '#6EA8FE', '#E9B45C', '#A78BFA', '#FB923C', '#5CC8C8', '#AAB5C5']")
  }

  foreach ($k in $map.Keys) { $t = $t.Replace($k, $map[$k]) }

  if ($t -ne $o) { [System.IO.File]::WriteAllText($p, $t, $utf8); Write-Host "updated $($_.Name)" }
}