# AuditPulse Linux Agent

Skrip agent berbasis Bash (`audit-push.sh`) untuk menjalankan audit keamanan dependensi proyek (`composer`, `npm`, dan `pip`) di server Linux lalu mengirim hasilnya ke Audit Hub.

## Prasyarat

- `bash`
- `jq`
- `curl`
- Tool audit sesuai ekosistem proyek yang dipantau:
    - `composer` (untuk proyek `composer`)
    - `npm` (untuk proyek `npm`)
    - `pip-audit` (untuk proyek `pip`)

## Instalasi

Buat direktori untuk script dan konfigurasi, salin `audit-push.sh`, lalu beri izin eksekusi:

```bash
sudo mkdir -p /opt/auditpulse/agents/linux /etc/auditpulse
sudo cp audit-push.sh /opt/auditpulse/agents/linux/
sudo chmod +x /opt/auditpulse/agents/linux/audit-push.sh
```

## Konfigurasi `projects.json`

Salin contoh `projects.json` ke `/etc/auditpulse/projects.json` lalu sesuaikan isinya:

```bash
sudo cp projects.json /etc/auditpulse/projects.json
sudo chmod 640 /etc/auditpulse/projects.json
```

Atau buat file `/etc/auditpulse/projects.json` secara manual berisi daftar proyek yang akan diaudit:

```json
[
    {
        "name": "nama-proyek-composer",
        "path": "/var/www/app-composer",
        "ecosystem": "composer"
    },
    {
        "name": "nama-proyek-npm",
        "path": "/var/www/app-npm",
        "ecosystem": "npm"
    },
    {
        "name": "nama-proyek-pip",
        "path": "/opt/app-python",
        "ecosystem": "pip"
    }
]
```

> Nilai `ecosystem` yang didukung: `composer`, `npm`, dan `pip`.

## Variabel Lingkungan

| Variabel                   | Wajib | Keterangan                                                                      |
| -------------------------- | ----- | ------------------------------------------------------------------------------- |
| `AUDIT_HUB_URL`            | Ya    | URL endpoint ingest, misalnya `https://audit.example.com/api/v1/audits/ingest`. |
| `AUDIT_AGENT_TOKEN`        | Ya    | Bearer token untuk autentikasi ke Audit Hub.                                    |
| `AUDIT_HOST_NAME`          | Tidak | Nama host yang dilaporkan (default: `$(hostname -s)`).                          |
| `COMPOSER_ALLOW_SUPERUSER` | Tidak | Default `1` agar Composer dapat berjalan sebagai root/superuser.                |
| `HOME`                     | Tidak | Default `/root` jika belum diset (misalnya saat dijalankan dari cron).          |

Argumen pertama script adalah path ke file konfigurasi proyek (default: `/etc/auditpulse/projects.json`).

## Penjadwalan dengan Cron

Buka editor crontab:

```bash
crontab -e
```

Tambahkan konfigurasi berikut (ganti URL dan `<AGENT_TOKEN>` sesuai environment):

```cron
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
AUDIT_HUB_URL=https://audit.example.com/api/v1/audits/ingest
AUDIT_AGENT_TOKEN=<AGENT_TOKEN>
COMPOSER_ALLOW_SUPERUSER=1

0 2 * * * /opt/auditpulse/agents/linux/audit-push.sh /etc/auditpulse/projects.json >> /var/log/auditpulse.log 2>&1
```

Contoh jadwal cron:

- `0 2 * * *` — berjalan pukul 02:00 setiap hari (menit 0, jam 2).
- `*/5 * * * *` — berjalan setiap 5 menit sepanjang hari (00:00, 00:05, 00:10, dst.).

## Pengujian Manual

### 1. Uji script seperti environment cron

Gunakan `env -i` untuk mensimulasikan environment cron yang minimal dan mencatat output ke log:

```bash
sudo env -i \
  PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin \
  AUDIT_HUB_URL="https://audit.example.com/api/v1/audits/ingest" \
  AUDIT_AGENT_TOKEN="<AGENT_TOKEN>" \
  /opt/auditpulse/agents/linux/audit-push.sh /etc/auditpulse/projects.json \
  2>&1 | sudo tee -a /var/log/auditpulse.log
```

### 2. Uji endpoint API dengan `curl`

Untuk memastikan endpoint dan token bekerja sebelum mengandalkan agent:

```bash
curl -i -X POST "https://audit.example.com/api/v1/audits/ingest" \
  -H "Authorization: Bearer <AGENT_TOKEN>" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -d '{
    "host": {"name": "linux-app-01", "os": "linux"},
    "project": {"name": "demo", "path": "/opt/demo", "ecosystem": "composer"},
    "status": "clean",
    "scanned_at": "2026-12-27T01:00:00Z",
    "raw_exit_code": 0,
    "vulnerabilities": []
  }'
```
