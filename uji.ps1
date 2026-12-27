# uji.ps1 — Skrip uji Tahap 1 (Apps Script Api.gs)
# Catatan keamanan:
# - URL Web App dan API_TOKEN diminta saat skrip dijalankan (tidak disimpan di file).
# - WAJIB gunakan SALINAN spreadsheet uji dan alamat email uji (bukan mitra asli).

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

Write-Host '=================================================' -ForegroundColor Cyan
Write-Host '  UJI API APPS SCRIPT - TRACKING EMAIL MITRA' -ForegroundColor Cyan
Write-Host '=================================================' -ForegroundColor Cyan
Write-Host 'Pastikan SPREADSHEET_ID di Script Properties sudah' -ForegroundColor Yellow
Write-Host 'diisi ID SALINAN UJI (bukan spreadsheet asli)!' -ForegroundColor Yellow
Write-Host ''

# 1. Input saat runtime (tidak ditulis di file)
$WebAppUrl = (Read-Host 'Masukkan Web App URL Apps Script').Trim()
if ([string]::IsNullOrWhiteSpace($WebAppUrl)) {
    Write-Host 'URL tidak boleh kosong.' -ForegroundColor Red
    exit 1
}

$TokenSecure = Read-Host 'Masukkan API_TOKEN (karakter disembunyikan)' -AsSecureString
$Bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($TokenSecure)
try {
    $ApiToken = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($Bstr).Trim()
} finally {
    [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($Bstr)
}

if ([string]::IsNullOrWhiteSpace($ApiToken)) {
    Write-Host 'Token tidak boleh kosong.' -ForegroundColor Red
    exit 1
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

$TestMitra = 'MITRA UJI'
$TestPic = 'Lutfi'
$TestUser = 'Lutfi'

function Invoke-GasApi {
    param(
        [string]$Action,
        [string]$Token,
        [string]$User = $TestUser,
        [hashtable]$Payload = @{}
    )

    $BodyObj = @{
        token   = $Token
        action  = $Action
        user    = $User
        payload = $Payload
    }
    $JsonBody = $BodyObj | ConvertTo-Json -Depth 10 -Compress
    $Bytes = [System.Text.Encoding]::UTF8.GetBytes($JsonBody)

    try {
        return Invoke-RestMethod -Uri $WebAppUrl -Method Post -ContentType 'application/json; charset=utf-8' -Body $Bytes -TimeoutSec 60
    } catch {
        throw "Gagal memanggil API ($Action): $($_.Exception.Message)"
    }
}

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

$CreatedRow = $null
$CreatedIdKirim = $null

try {
    Write-Host ''
    Write-Host 'Memulai rangkaian pengujian...' -ForegroundColor Cyan
    Write-Host ''

    # TES 1: ping (token benar)
    $r1 = Invoke-GasApi -Action 'ping' -Token $ApiToken -User 'admin'
    Show-StepResult -Step 'Tes 1 - ping (token valid)' -Passed ($r1.ok -eq $true) -Detail "Spreadsheet: $($r1.spreadsheetName) | PIC: $($r1.picList -join ', ')"
    if (-not $r1.ok) {
        throw "Hentikan uji karena ping gagal: $($r1.error)"
    }

    # TES 2: ping (token salah -> wajib ditolak)
    $r2 = Invoke-GasApi -Action 'ping' -Token 'TOKEN_SALAH_SENGAJA' -User 'admin'
    Show-StepResult -Step 'Tes 2 - ping (token salah harus ditolak)' -Passed ($r2.ok -eq $false) -Detail "Respons: $($r2.error)"

    # TES 3: lookupProject
    $r3 = Invoke-GasApi -Action 'lookupProject' -Token $ApiToken -User 'admin' -Payload @{ no = $TestNo }
    if ($r3.ok) {
        Show-StepResult -Step 'Tes 3 - lookupProject' -Passed $true -Detail "Customer: $($r3.proyek.customer) | Perihal: $($r3.proyek.perihal)"
    } else {
        Show-StepResult -Step 'Tes 3 - lookupProject' -Passed $false -Detail "Error: $($r3.error)"
        throw "Hentikan uji karena No. '$TestNo' tidak ditemukan."
    }

    # TES 4: createRow
    $r4 = Invoke-GasApi -Action 'createRow' -Token $ApiToken -User $TestUser -Payload @{
        no    = $TestNo
        mitra = $TestMitra
        email = $TestEmail
        cc    = ''
        pic   = $TestPic
    }
    if ($r4.ok) {
        $CreatedRow = $r4.row.row
        Show-StepResult -Step 'Tes 4 - createRow' -Passed $true -Detail "Baris baru: $CreatedRow | No.: $($r4.row.no) | Mitra: $($r4.row.mitra)"
    } else {
        Show-StepResult -Step 'Tes 4 - createRow' -Passed $false -Detail "Error: $($r4.error)"
        throw "Hentikan uji karena gagal membuat baris uji. Jika baris '$TestMitra' untuk No. '$TestNo' sudah ada di salinan, hapus dulu baris itu lalu jalankan ulang."
    }

    # TES 5: createDraft (P3)
    $r5 = Invoke-GasApi -Action 'createDraft' -Token $ApiToken -User $TestUser -Payload @{
        row   = $CreatedRow
        no    = $TestNo
        mitra = $TestMitra
        tahap = 'P3'
    }
    if ($r5.ok) {
        $CreatedIdKirim = $r5.row.idKirim
        Show-StepResult -Step 'Tes 5 - createDraft (P3)' -Passed $true -Detail "ID_Kirim: $CreatedIdKirim | Status: $($r5.row.status)"
        Write-Host ''
        Write-Host '  --- KANDIDAT LINK DRAFT GMAIL (UJI DI BROWSER AKUN UTAMA) ---' -ForegroundColor Yellow
        Write-Host "  draftId   : $($r5.draftInfo.draftId)" -ForegroundColor Gray
        Write-Host "  messageId : $($r5.draftInfo.messageId)" -ForegroundColor Gray
        Write-Host "  threadId  : $($r5.draftInfo.threadId)" -ForegroundColor Gray
        if ($r5.draftInfo.draftUrlCandidates) {
            foreach ($cand in $r5.draftInfo.draftUrlCandidates) {
                Write-Host "  * $($cand.label):" -ForegroundColor Cyan
                Write-Host "    $($cand.url)" -ForegroundColor White
            }
        }
        Write-Host "  * Cadangan Folder Draft:" -ForegroundColor Cyan
        Write-Host "    $($r5.draftInfo.fallbackDraftUrl)" -ForegroundColor White
        Write-Host '  -------------------------------------------------------------' -ForegroundColor Yellow
        Write-Host ''
    } else {
        Show-StepResult -Step 'Tes 5 - createDraft (P3)' -Passed $false -Detail "Error: $($r5.error)"
        throw "Hentikan uji karena gagal membuat draft."
    }

    # TES 6: refreshRow
    $r6 = Invoke-GasApi -Action 'refreshRow' -Token $ApiToken -User $TestUser -Payload @{
        idKirim = $CreatedIdKirim
    }
    Show-StepResult -Step 'Tes 6 - refreshRow' -Passed ($r6.ok -eq $true) -Detail "Status: $($r6.row.status) | Catatan: $($r6.row.catatan) | Error: $($r6.error)"

    # Jeda agar user bisa menguji kandidat link draft sebelum dihapus oleh cancelRow
    Write-Host ''
    $null = Read-Host 'Silakan uji kandidat link draft di Gmail sekarang. Jika sudah dicatat, tekan ENTER untuk lanjut ke cancelRow (draft uji akan dihapus)'
    Write-Host ''

    # TES 7: cancelRow
    $r7 = Invoke-GasApi -Action 'cancelRow' -Token $ApiToken -User $TestUser -Payload @{
        idKirim = $CreatedIdKirim
    }
    Show-StepResult -Step 'Tes 7 - cancelRow' -Passed ($r7.ok -eq $true) -Detail "Status: $($r7.row.status) | Catatan: $($r7.row.catatan) | Error: $($r7.error)"

    # TES 8: listRows
    $r8 = Invoke-GasApi -Action 'listRows' -Token $ApiToken -User 'admin'
    Show-StepResult -Step 'Tes 8 - listRows' -Passed ($r8.ok -eq $true) -Detail "Total baris: $($r8.summary.total) | Batal: $($r8.summary.Batal)"

    # TES 9: listAudit
    $r9 = Invoke-GasApi -Action 'listAudit' -Token $ApiToken -User 'admin' -Payload @{ limit = 10 }
    if ($r9.ok) {
        Show-StepResult -Step 'Tes 9 - listAudit' -Passed $true -Detail "Jumlah entri terbaca: $($r9.logs.Count)"
        Write-Host '  --- 5 ENTRI AUDIT_LOG TERAKHIR ---' -ForegroundColor Cyan
        $r9.logs | Select-Object -First 5 | ForEach-Object {
            Write-Host "  $($_.waktu) | $($_.user) | $($_.aksi) | $($_.target) | $($_.hasil)" -ForegroundColor Gray
        }
    } else {
        Show-StepResult -Step 'Tes 9 - listAudit' -Passed $false -Detail "Error: $($r9.error)"
    }

    Write-Host ''
    Write-Host 'Selesai! Silakan laporkan hasil tes dan link draft Gmail mana yang berhasil.' -ForegroundColor Green
} catch {
    Write-Host ''
    Write-Host "UJI DIHENTIKAN: $($_.Exception.Message)" -ForegroundColor Red
} finally {
    $ApiToken = $null
    $TokenSecure = $null
}
