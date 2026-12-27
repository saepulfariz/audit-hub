# AuditPulse Windows Agent

Skrip agent berbasis PowerShell (`Invoke-AuditPush.ps1`) untuk menjalankan audit keamanan dependensi proyek (`composer`, `npm`, dan `pip`) di server/mesin Windows lalu mengirim hasilnya ke Audit Hub.

## Prasyarat

- Windows PowerShell (`powershell.exe`)
- Tool audit sesuai ekosistem proyek yang dipantau (tersedia di `PATH`):
    - `composer` (untuk proyek `composer`)
    - `npm` (untuk proyek `npm`)
    - `pip-audit` (untuk proyek `pip`)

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
