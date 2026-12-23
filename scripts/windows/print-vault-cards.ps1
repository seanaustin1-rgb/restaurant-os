# Prints today's Spirit Vault table cards (two per letter sheet). Run by the "Vault daily cards"
# scheduled task at 10 a.m. and at sign-in; prints once a day, so a late start still prints.
#   Reprint now:     .\print-vault-cards.ps1 -Force
#   Check, no paper: .\print-vault-cards.ps1 -PreviewOnly
param([switch]$Force, [switch]$PreviewOnly)
$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:LOCALAPPDATA 'VaultCards'
$log = Join-Path $dir 'print.log'
function Log($text) { Add-Content $log "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $text" }
$work = $null
try {
  $config = Get-Content (Join-Path $dir 'config.json') -Raw | ConvertFrom-Json
  $stamp = Join-Path $dir 'last-printed.txt'
  $today = Get-Date -Format 'yyyy-MM-dd'
  if (-not $Force -and -not $PreviewOnly) {
    if ((Get-Date).Hour -lt $config.hour) { exit 0 }
    if ((Test-Path $stamp) -and (Get-Content $stamp -Raw).Trim() -eq $today) { exit 0 }
  }
  $secure = Get-Content (Join-Path $dir 'token.txt') -Raw | ForEach-Object { ConvertTo-SecureString $_.Trim() }
  $token = (New-Object Net.NetworkCredential('', $secure)).Password
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $work = Join-Path $env:TEMP ('vault-' + [guid]::NewGuid())
  New-Item -ItemType Directory $work | Out-Null
  $html = Join-Path $work 'cards.html'; $png = Join-Path $work 'cards.png'
  for ($try = 1; ; $try++) {   # the network can lag a few minutes after a power cut
    try {
      Invoke-WebRequest $config.url -Headers @{ Authorization = "Bearer $token" } -OutFile $html -UseBasicParsing -MaximumRedirection 0 -TimeoutSec 30
      break
    } catch { if ($try -ge 10) { throw }; Start-Sleep 30 }
  }
  $uri = ([Uri]$html).AbsoluteUri
  $chromeArgs = '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', "--user-data-dir=`"$work\profile`"",
    '--window-size=816,1056', '--force-device-scale-factor=3', '--virtual-time-budget=8000',
    "--screenshot=`"$png`"", "`"$uri`""
  # The page's own Print button must not land on paper.
  (Get-Content $html -Raw -Encoding UTF8) -replace '<button class="print".*?</button>', '' | Set-Content $html -Encoding UTF8
  $chrome = Start-Process $config.chrome -ArgumentList $chromeArgs -PassThru -WindowStyle Hidden
  if (-not $chrome.WaitForExit(90000)) { $chrome.Kill(); throw 'Chrome timed out' }
  if (-not (Test-Path $png) -or (Get-Item $png).Length -lt 20000) { throw 'Chrome produced no card image' }
  if ($PreviewOnly) {
    Copy-Item $png (Join-Path $dir 'preview.png') -Force
    Log 'preview saved'; exit 0
  }
  Add-Type -AssemblyName System.Drawing
  $image = [Drawing.Image]::FromFile($png)
  try {
    $doc = New-Object Drawing.Printing.PrintDocument
    $doc.DocumentName = 'Vault daily cards'
    $doc.PrinterSettings.PrinterName = $config.printer
    if (-not $doc.PrinterSettings.IsValid) { throw "Printer not found: $($config.printer)" }
    $doc.PrinterSettings.Copies = $config.sheets
    $letter = $doc.PrinterSettings.PaperSizes | Where-Object Kind -eq 'Letter' | Select-Object -First 1
    if ($letter) { $doc.DefaultPageSettings.PaperSize = $letter }
    $doc.DefaultPageSettings.Landscape = $false
    $doc.PrintController = New-Object Drawing.Printing.StandardPrintController   # no dialog
    $doc.add_PrintPage({ param($s, $e)
      # Page units are 1/100 inch. Offset by the hard margin so the cut line stays centered.
      $e.Graphics.DrawImage($image, [Drawing.RectangleF]::new(-$e.PageSettings.HardMarginX, -$e.PageSettings.HardMarginY, 850, 1100))
    })
    $doc.Print()
  } finally { $image.Dispose() }
  # A manual reprint never counts as the morning run (after midnight it still carries last night's code).
  if (-not $Force) { Set-Content $stamp $today }
  Log "sent $($config.sheets) sheet(s) to $($config.printer)"
} catch {
  Log "FAILED: $($_.Exception.Message)"
  exit 1
} finally {
  if ($work -and (Test-Path $work)) { Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue }
}
