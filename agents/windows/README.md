# AuditPulse Windows Agent

Skrip agent berbasis PowerShell (`Invoke-AuditPush.ps1`) untuk menjalankan audit keamanan dependensi proyek (`composer`, `npm`, dan `pip`) di server/mesin Windows lalu mengirim hasilnya ke Audit Hub.

## Prasyarat

- Windows PowerShell (`powershell.exe`)
- Tool audit sesuai ekosistem proyek yang dipantau (tersedia di `PATH` atau di lokasi fallback yang dikonfigurasi pada script):
    - `composer.bat` (untuk proyek `composer`)
    - `npm.cmd` (untuk proyek `npm`)
    - `pip-audit.exe` (untuk proyek `pip`)

## Konfigurasi Path Tool & Environment

`Invoke-AuditPush.ps1` menggunakan fungsi `Resolve-ToolCommand` untuk mencari lokasi executable (`composer.bat`, `npm.cmd`, dan `pip-audit.exe`) dari `PATH`. Jika tidak ditemukan—misalnya saat dijalankan dari Task Scheduler—script akan memakai daftar **fallback path** berikut:

- **Composer**:
    - `C:\Users\<username>\.config\herd\bin\composer.bat`
    - `C:\ProgramData\ComposerSetup\bin\composer.bat`
- **npm**:
    - `C:\Program Files\nodejs\npm.cmd`
- **pip-audit**:
    - `C:\Users\<username>\AppData\Local\Programs\Python\Python312\Scripts\pip-audit.exe`

Selain itu, di dalam fungsi `Invoke-EcosystemAudit` terdapat bagian yang ditandai komentar `# --- MULAI EDIT DI SINI ---` hingga `# --- SELESAI EDIT ---`:

- Menambahkan direktori **Laravel Herd** (`$herdBin` beserta subdirektori versi PHP di dalamnya), `C:\Program Files\nodejs`, dan `C:\ProgramData\ComposerSetup\bin` ke `Path` proses jika folder tersebut ada.
- Mengatur `COMPOSER_HOME` ke `C:\Users\<username>\.config\herd\composer` apabila belum diset.

> **Penting:** Ganti placeholder `<username>` di dalam [Invoke-AuditPush.ps1](Invoke-AuditPush.ps1) (baik pada fallback path maupun `$herdBin` / `COMPOSER_HOME`) dengan nama user Windows Anda, atau sesuaikan path jika menggunakan instalasi PHP/Composer/Node/Python di lokasi lain.

## Konfigurasi `projects.json`

Sesuaikan file `projects.json` di folder `agents\windows\` berisi daftar proyek yang akan diaudit:

```json
[
    {
        "name": "audit-hub-composer",
        "path": "D:\\Herd\\audit-hub",
        "ecosystem": "composer"
    },
    {
        "name": "audit-hub-npm",
        "path": "D:\\Herd\\audit-hub",
        "ecosystem": "npm"
    }
]
```

> Nilai `ecosystem` yang didukung: `composer`, `npm`, dan `pip`. Gunakan double backslash (`\\`) untuk path Windows di dalam JSON.

## Parameter

| Parameter       | Wajib | Default             | Keterangan                                                                  |
| --------------- | ----- | ------------------- | --------------------------------------------------------------------------- |
| `-HubUrl`       | Ya    | —                   | URL endpoint ingest, misalnya `http://localhost:8000/api/v1/audits/ingest`. |
| `-Token`        | Ya    | —                   | Bearer token untuk autentikasi ke Audit Hub.                                |
| `-HostName`     | Tidak | `$env:COMPUTERNAME` | Nama host yang dilaporkan ke Audit Hub.                                     |
| `-ProjectsFile` | Tidak | `.\projects.json`   | Path ke file konfigurasi daftar proyek.                                     |
| `-TimeoutSec`   | Tidak | `120`               | Batas waktu request HTTP ke Audit Hub (dalam detik).                        |

## Menjalankan Manual

### Dari PowerShell (di dalam folder agent)

```powershell
Set-Location D:\Herd\audit-hub\agents\windows
.\Invoke-AuditPush.ps1 `
  -HubUrl "http://localhost:8000/api/v1/audits/ingest" `
  -Token "TOKEN" `
  -HostName $env:COMPUTERNAME `
  -ProjectsFile ".\projects.json"
```

### Satu baris (cocok untuk Task Scheduler / CMD)

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "D:\Herd\audit-hub\agents\windows\Invoke-AuditPush.ps1" -HubUrl "http://localhost:8000/api/v1/audits/ingest" -Token "TOKEN" -HostName $env:COMPUTERNAME -ProjectsFile "D:\Herd\audit-hub\agents\windows\projects.json"
```

## Penjadwalan dengan Task Scheduler

Saat membuat task baru di Windows Task Scheduler:

- **Program/script**: `powershell.exe`
- **Add arguments**:
    ```text
    -NoProfile -ExecutionPolicy Bypass -File "D:\Herd\audit-hub\agents\windows\Invoke-AuditPush.ps1" -HubUrl "http://localhost:8000/api/v1/audits/ingest" -Token "TOKEN" -HostName $env:COMPUTERNAME -ProjectsFile "D:\Herd\audit-hub\agents\windows\projects.json"
    ```
- **Start in**: `D:\Herd\audit-hub\agents\windows`
- Sesuaikan trigger jadwal (misalnya harian pukul 02:00).

> Ganti `TOKEN`, URL, dan path sesuai environment Anda.
