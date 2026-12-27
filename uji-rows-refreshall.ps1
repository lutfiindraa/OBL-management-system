# uji-rows-refreshall.ps1 — Uji tambahan endpoint yang belum masuk tes Tahap 2:
# 1. GET  /api/email-mitra/rows
# 2. POST /api/email-mitra/refresh-all
# Password diminta saat dijalankan (tidak disimpan di file).

$ErrorActionPreference = 'Stop'

$BaseUrl = (Read-Host 'URL backend [default: http://localhost:3001]').Trim()
if ([string]::IsNullOrWhiteSpace($BaseUrl)) { $BaseUrl = 'http://localhost:3001' }
$BaseUrl = $BaseUrl.TrimEnd('/')

$Username = (Read-Host 'Masukkan username login [default: Lutfi]').Trim()
if ([string]::IsNullOrWhiteSpace($Username)) { $Username = 'Lutfi' }

$PwdSecure = Read-Host "Masukkan password untuk $Username (disembunyikan)" -AsSecureString
$Bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($PwdSecure)
try {
    $Password = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($Bstr)
} finally {
    [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($Bstr)
}

$Session = New-Object Microsoft.PowerShell.Commands.WebRequestSession

try {
    $loginBody = [System.Text.Encoding]::UTF8.GetBytes((@{ username = $Username; password = $Password } | ConvertTo-Json -Compress))
    $login = Invoke-RestMethod -Uri "$BaseUrl/api/auth/login" -Method Post -ContentType 'application/json; charset=utf-8' -Body $loginBody -WebSession $Session -TimeoutSec 30
    Write-Host "[LULUS] Login sebagai $($login.user.displayName)" -ForegroundColor Green

    $rows = Invoke-RestMethod -Uri "$BaseUrl/api/email-mitra/rows" -Method Get -WebSession $Session -TimeoutSec 60
    Write-Host "[LULUS] GET /api/email-mitra/rows -> total: $($rows.summary.total) | PIC: $($rows.picList -join ', ')" -ForegroundColor Green

    $refAll = Invoke-RestMethod -Uri "$BaseUrl/api/email-mitra/refresh-all" -Method Post -ContentType 'application/json; charset=utf-8' -Body '{}' -WebSession $Session -TimeoutSec 60
    Write-Host "[LULUS] POST /api/email-mitra/refresh-all -> ok: $($refAll.ok) | total: $($refAll.summary.total) | updatedAt: $($refAll.updatedAt)" -ForegroundColor Green

    $null = Invoke-RestMethod -Uri "$BaseUrl/api/auth/logout" -Method Post -WebSession $Session -TimeoutSec 15
    Write-Host '[LULUS] Logout selesai.' -ForegroundColor Green
} catch {
    Write-Host "[GAGAL] $($_.Exception.Message)" -ForegroundColor Red
} finally {
    $Password = $null
    $PwdSecure = $null
}
