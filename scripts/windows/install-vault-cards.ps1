# Sets up the daily Vault card print job for the signed-in Windows user. Safe to re-run.
#   .\install-vault-cards.ps1 -Printer "Exact printer name"
# First run creates a print token and copies it to the clipboard. Paste it into Vercel as
# SPIRIT_VAULT_PRINT_TOKEN (Production), then redeploy. The PC keeps it encrypted for this user.
param([Parameter(Mandatory)][string]$Printer, [ValidateRange(1, 20)][int]$Sheets = 1, [ValidateRange(4, 23)][int]$Hour = 10,
  [string]$Url = 'https://www.outfrontdata.com/vault/daily-cards', [switch]$NewToken)
$ErrorActionPreference = 'Stop'
Get-Printer -Name $Printer | Out-Null
$browser = "$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe" |
  Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) { throw 'Chrome or Edge is required.' }
$dir = Join-Path $env:LOCALAPPDATA 'VaultCards'
New-Item -ItemType Directory $dir -Force | Out-Null
$script = Join-Path $dir 'print-vault-cards.ps1'
Copy-Item (Join-Path $PSScriptRoot 'print-vault-cards.ps1') $script -Force
@{ printer = $Printer; sheets = $Sheets; hour = $Hour; url = $Url; chrome = $browser } | ConvertTo-Json | Set-Content (Join-Path $dir 'config.json') -Encoding UTF8
$tokenFile = Join-Path $dir 'token.txt'
if ($NewToken -or -not (Test-Path $tokenFile)) {
  $bytes = New-Object byte[] 32
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create(); $rng.GetBytes($bytes); $rng.Dispose()
  $token = -join ($bytes | ForEach-Object { $_.ToString('x2') })
  ConvertTo-SecureString $token -AsPlainText -Force | ConvertFrom-SecureString | Set-Content $tokenFile
  Set-Clipboard $token
  Write-Host 'New token copied to the clipboard. Paste it into Vercel as SPIRIT_VAULT_PRINT_TOKEN, then redeploy.'
}
$user = "$env:USERDOMAIN\$env:USERNAME"
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$script`""
$triggers = @((New-ScheduledTaskTrigger -Daily -At ([datetime]::Today.AddHours($Hour))), (New-ScheduledTaskTrigger -AtLogOn -User $user))
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 30) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName 'Vault daily cards' -Action $action -Trigger $triggers -Settings $settings -Principal (New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive) -Force | Out-Null
Write-Host "Installed: $Sheets sheet(s) daily at ${Hour}:00 to $Printer."
