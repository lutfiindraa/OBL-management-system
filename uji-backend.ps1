# uji-backend.ps1 — Skrip uji Tahap 2 (Backend Node.js + Express)
# Catatan keamanan:
# - Password diminta saat dijalankan (tidak ditulis di file).
# - Pastikan backend/.env memakai URL Web App dari SALINAN UJI.

$ErrorActionPreference = 'Stop'

Write-Host '====================================================' -ForegroundColor Cyan
Write-Host '  UJI BACKEND EXPRESS - TRACKING EMAIL MITRA' -ForegroundColor Cyan
Write-Host '====================================================' -ForegroundColor Cyan
Write-Host 'Pastikan server backend sedang berjalan (npm run dev di folder backend).' -ForegroundColor Yellow
Write-Host 'Pastikan backend/.env mengarah ke SALINAN UJI!' -ForegroundColor Yellow
Write-Host ''

$BaseUrl = (Read-Host 'URL backend [default: http://localhost:3001]').Trim()
if ([string]::IsNullOrWhiteSpace($BaseUrl)) {
    $BaseUrl = 'http://localhost:3001'
}
$BaseUrl = $BaseUrl.TrimEnd('/')

$Username = (Read-Host 'Masukkan username login [default: Lutfi]').Trim()
if ([string]::IsNullOrWhiteSpace($Username)) {
    $Username = 'Lutfi'
}

$PwdSecure = Read-Host "Masukkan password untuk $Username (disembunyikan)" -AsSecureString
$Bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($PwdSecure)
try {
    $Password = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($Bstr)
} finally {
    [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($Bstr)
}

$TestNo = (Read-Host 'Masukkan No. proyek uji dari Monitoring OBL [default: 1]').Trim()
if ([string]::IsNullOrWhiteSpace($TestNo)) {
    $TestNo = '1'
}

$TestEmail = (Read-Host 'Masukkan email uji untuk MITRA UJI (bukan mitra asli)').Trim()
if ([string]::IsNullOrWhiteSpace($TestEmail)) {
    Write-Host 'Email uji tidak boleh kosong.' -ForegroundColor Red
    exit 1
}

$TestMitra = 'MITRA UJI BACKEND'
$TestPic = 'Lutfi'
$Session = New-Object Microsoft.PowerShell.Commands.WebRequestSession

function Show-StepResult {
    param(
        [string]$Step,
        [bool]$Passed,
        [string]$Detail
    )
    if ($Passed) {
        Write-Host "[LULUS] $Step" -ForegroundColor Green
    } else {
        Write-Host "[GAGAL] $Step" -ForegroundColor Red
    }
    if ($Detail) {
        Write-Host "        $Detail" -ForegroundColor Gray
    }
}

function Call-Backend {
    param(
        [string]$Method,
        [string]$Path,
        [hashtable]$Body = $null,
        [bool]$UseSession = $true
    )
    $Uri = "$BaseUrl$Path"
    $Params = @{
        Uri         = $Uri
        Method      = $Method
        TimeoutSec  = 60
        ContentType = 'application/json; charset=utf-8'
    }
    if ($UseSession) {
        $Params['WebSession'] = $Session
    }
    if ($null -ne $Body) {
        $Json = $Body | ConvertTo-Json -Depth 10 -Compress
        $Params['Body'] = [System.Text.Encoding]::UTF8.GetBytes($Json)
    }

    try {
        $resp = Invoke-RestMethod @Params
        return @{ Status = 200; Data = $resp }
    } catch {
        $statusCode = 0
        $errData = $null
        if ($_.Exception.Response) {
            $statusCode = [int]$_.Exception.Response.StatusCode
            $stream = $_.Exception.Response.GetResponseStream()
            if ($stream) {
                $reader = New-Object System.IO.StreamReader($stream)
                $rawText = $reader.ReadToEnd()
                try { $errData = $rawText | ConvertFrom-Json } catch { $errData = @{ error = $rawText } }
            }
        } else {
            $errData = @{ error = $_.Exception.Message }
        }
        return @{ Status = $statusCode; Data = $errData }
    }
}

try {
    Write-Host ''
    Write-Host 'Memulai uji backend...' -ForegroundColor Cyan
    Write-Host ''

    # TES 1: health check
    $h = Call-Backend -Method 'Get' -Path '/api/health' -UseSession $false
    Show-StepResult -Step 'Tes 1 - GET /api/health' -Passed ($h.Data.ok -eq $true) -Detail "Mode link draft: $($h.Data.gmailDraftLinkMode)"

    # TES 2: akses tanpa login wajib 401
    $unauth = Call-Backend -Method 'Get' -Path '/api/email-mitra/rows' -UseSession $false
    Show-StepResult -Step 'Tes 2 - Akses tanpa login harus ditolak (401)' -Passed ($unauth.Status -eq 401) -Detail "HTTP $($unauth.Status) | $($unauth.Data.error)"

    # TES 3: login password salah wajib 401
    $badLogin = Call-Backend -Method 'Post' -Path '/api/auth/login' -Body @{ username = $Username; password = 'PASSWORD_SALAH_SENGAJA' } -UseSession $false
    Show-StepResult -Step 'Tes 3 - Login password salah harus ditolak (401)' -Passed ($badLogin.Status -eq 401) -Detail "HTTP $($badLogin.Status) | $($badLogin.Data.error)"

    # TES 4: login benar
    $login = Call-Backend -Method 'Post' -Path '/api/auth/login' -Body @{ username = $Username; password = $Password } -UseSession $true
    if (-not $login.Data.ok) {
        Show-StepResult -Step 'Tes 4 - POST /api/auth/login' -Passed $false -Detail "HTTP $($login.Status) | $($login.Data.error)"
        throw 'Hentikan uji karena login gagal. Pastikan sudah menjalankan npm run setup-users.'
    }
    $LoggedInName = $login.Data.user.displayName
    Show-StepResult -Step 'Tes 4 - POST /api/auth/login' -Passed $true -Detail "Login sebagai: $LoggedInName ($($login.Data.user.role))"

    # TES 5: GET /api/auth/me
    $me = Call-Backend -Method 'Get' -Path '/api/auth/me'
    Show-StepResult -Step 'Tes 5 - GET /api/auth/me' -Passed ($me.Data.ok -eq $true -and $me.Data.user.displayName -eq $LoggedInName) -Detail "User aktif: $($me.Data.user.displayName)"

    # TES 6: lookup proyek
    $proyek = Call-Backend -Method 'Get' -Path "/api/email-mitra/proyek/$TestNo"
    if (-not $proyek.Data.ok) {
        Show-StepResult -Step "Tes 6 - GET /api/email-mitra/proyek/$TestNo" -Passed $false -Detail "$($proyek.Data.error)"
        throw "No. '$TestNo' tidak ditemukan."
    }
    Show-StepResult -Step "Tes 6 - GET /api/email-mitra/proyek/$TestNo" -Passed $true -Detail "Customer: $($proyek.Data.proyek.customer)"

    # TES 7: tambah baris (sertakan user palsu di body untuk memastikan diabaikan backend!)
    $create = Call-Backend -Method 'Post' -Path '/api/email-mitra/rows' -Body @{
        no    = $TestNo
        mitra = $TestMitra
        email = $TestEmail
        cc    = ''
        pic   = $TestPic
        user  = 'USER_PALSU_DARI_BROWSER'
    }
    if (-not $create.Data.ok) {
        Show-StepResult -Step 'Tes 7 - POST /api/email-mitra/rows' -Passed $false -Detail "$($create.Data.error)"
        throw "Gagal menambah baris uji. Jika '$TestMitra' untuk No. '$TestNo' sudah ada, hapus dulu di salinan."
    }
    $CreatedRow = $create.Data.row.row
    Show-StepResult -Step 'Tes 7 - POST /api/email-mitra/rows' -Passed $true -Detail "Baris: $CreatedRow | Mitra: $TestMitra"

    # TES 8: buat draft P3
    $draft = Call-Backend -Method 'Post' -Path '/api/email-mitra/draft' -Body @{
        row   = $CreatedRow
        no    = $TestNo
        mitra = $TestMitra
        tahap = 'P3'
        user  = 'USER_PALSU_DARI_BROWSER'
    }
    if (-not $draft.Data.ok) {
        Show-StepResult -Step 'Tes 8 - POST /api/email-mitra/draft (P3)' -Passed $false -Detail "$($draft.Data.error)"
        throw 'Gagal membuat draft.'
    }
    $IdKirim = $draft.Data.row.idKirim
    Show-StepResult -Step 'Tes 8 - POST /api/email-mitra/draft (P3)' -Passed $true -Detail "ID_Kirim: $IdKirim | Status: $($draft.Data.row.status)"
    Write-Host "        Link draft : $($draft.Data.gmailLink.draftUrl)" -ForegroundColor Cyan
    Write-Host "        Fallback   : $($draft.Data.gmailLink.fallbackDraftUrl)" -ForegroundColor Gray

    # TES 9: refresh baris
    $refresh = Call-Backend -Method 'Post' -Path '/api/email-mitra/refresh' -Body @{
        idKirim = $IdKirim
        user    = 'USER_PALSU_DARI_BROWSER'
    }
    Show-StepResult -Step 'Tes 9 - POST /api/email-mitra/refresh' -Passed ($refresh.Data.ok -eq $true) -Detail "Status: $($refresh.Data.row.status) | Catatan: $($refresh.Data.row.catatan)"

    Write-Host ''
    $null = Read-Host 'Silakan cek draft uji di Gmail jika perlu. Tekan ENTER untuk menguji cancelRow (draft uji akan dihapus)'
    Write-Host ''

    # TES 10: cancelRow lewat backend
    $cancel = Call-Backend -Method 'Post' -Path '/api/email-mitra/cancel' -Body @{
        idKirim = $IdKirim
        user    = 'USER_PALSU_DARI_BROWSER'
    }
    Show-StepResult -Step 'Tes 10 - POST /api/email-mitra/cancel (cancelRow)' -Passed ($cancel.Data.ok -eq $true -and $cancel.Data.row.status -eq 'Batal') -Detail "Status: $($cancel.Data.row.status) | Error: $($cancel.Data.error)"

    # TES 11: pastikan Audit_Log memakai nama user sesi login (bukan USER_PALSU_DARI_BROWSER)
    $audit = Call-Backend -Method 'Get' -Path '/api/audit?limit=10'
    $recent = @($audit.Data.logs | Select-Object -First 4)
    $hasSpoof = $recent | Where-Object { $_.user -eq 'USER_PALSU_DARI_BROWSER' }
    $hasReal = $recent | Where-Object { $_.user -eq $LoggedInName }
    $auditOk = ($audit.Data.ok -eq $true) -and ($null -eq $hasSpoof) -and ($null -ne $hasReal)
    Show-StepResult -Step 'Tes 11 - GET /api/audit (user wajib dari sesi login)' -Passed $auditOk -Detail "Entri terbaru: $($recent[0].user) | $($recent[0].aksi) | $($recent[0].hasil)"
    if ($audit.Data.ok) {
        $recent | ForEach-Object {
            Write-Host "        $($_.waktu) | $($_.user) | $($_.aksi) | $($_.target) | $($_.hasil)" -ForegroundColor Gray
        }
    }

    # TES 12: logout
    $logout = Call-Backend -Method 'Post' -Path '/api/auth/logout'
    Show-StepResult -Step 'Tes 12 - POST /api/auth/logout' -Passed ($logout.Data.ok -eq $true) -Detail "$($logout.Data.message)"

    Write-Host ''
    Write-Host 'Selesai! Semua langkah uji backend sudah dijalankan.' -ForegroundColor Green
} catch {
    Write-Host ''
    Write-Host "UJI DIHENTIKAN: $($_.Exception.Message)" -ForegroundColor Red
} finally {
    $Password = $null
    $PwdSecure = $null
}
