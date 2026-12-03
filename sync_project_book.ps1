# Automated Sync Script for "كتاب المشروع" (Project Master Book)
$ErrorActionPreference = "Continue"

$sourceMd = "d:\anti\project_book.md"
if (-not (Test-Path $sourceMd)) {
    Write-Error "Source file $sourceMd not found!"
    exit 1
}

$destinations = @(
    "D:\Hurghada Sea Tours\08 - Reports and Progress\كتاب_المشروع_HurghadaSeaTours.md",
    "C:\Users\hp\Documents\كتاب_المشروع_HurghadaSeaTours.md"
)

if (Test-Path "C:\Users\hp\OneDrive") {
    $destinations += "C:\Users\hp\OneDrive\كتاب_المشروع_HurghadaSeaTours.md"
}

foreach ($dest in $destinations) {
    try {
        Copy-Item -Path $sourceMd -Destination $dest -Force
        Write-Host "Synced to: $dest"
    } catch {
        Write-Warning "Failed to sync to $($dest): $_"
    }
}

# Generate styled HTML version for viewing in D:\Hurghada Sea Tours\08 - Reports and Progress
$content = Get-Content $sourceMd -Raw -Encoding UTF8
$html = @"
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <title>كتاب المشروع - Hurghada Sea Tours</title>
  <style>
    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.8; color: #1e293b; max-width: 900px; margin: 30px auto; padding: 20px; background: #f8fafc; }
    h1, h2, h3 { color: #0f172a; border-bottom: 2px solid #e2e8f0; padding-bottom: 8px; }
    pre, code { background: #e2e8f0; border-radius: 4px; padding: 2px 6px; font-family: Consolas, monospace; }
    table { width: 100%; border-collapse: collapse; margin: 20px 0; background: #fff; }
    th, td { border: 1px solid #cbd5e1; padding: 10px 14px; text-align: right; }
    th { background: #f1f5f9; color: #0f172a; font-weight: bold; }
    tr:nth-child(even) { background: #f8fafc; }
    blockquote { background: #eff6ff; border-right: 4px solid #3b82f6; margin: 15px 0; padding: 12px 18px; }
  </style>
</head>
<body>
<div style="background:#0284c7; color:#fff; padding:16px 24px; border-radius:8px; margin-bottom:24px;">
  <h2 style="margin:0; border:none; color:#fff;">📖 كتاب المشروع - Hurghada Sea Tours</h2>
  <p style="margin:6px 0 0; opacity:0.9;">النسخة المزامنة التلقائية - محدثة بتوقيت الجهاز: $(Get-Date -Format "yyyy-MM-dd HH:mm:ss")</p>
</div>
<pre style="white-space: pre-wrap; font-family: inherit; background: transparent; padding: 0; line-height: 1.8;">
$content
</pre>
</body>
</html>
"@

$htmlPath = "D:\Hurghada Sea Tours\08 - Reports and Progress\كتاب_المشروع_HurghadaSeaTours.html"
Set-Content -Path $htmlPath -Value $html -Encoding UTF8
Write-Host "Created interactive HTML viewer on D: $htmlPath"

# Git sync if inside repo
Set-Location -Path "d:\anti"
git add project_book.md
$status = git status --porcelain project_book.md
if ($status) {
    git commit -m "docs: automated daily sync of Project Master Book $(Get-Date -Format 'yyyy-MM-dd')"
    git push origin main
    Write-Host "Git repository synchronized and pushed to origin/main"
} else {
    Write-Host "Git repository is already up to date."
}
Write-Host "Sync process completed successfully at $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')."
