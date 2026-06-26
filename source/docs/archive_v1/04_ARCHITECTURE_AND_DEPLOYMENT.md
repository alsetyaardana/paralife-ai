# 04 — Architecture and Deployment

## Stack

- Python
- FastAPI
- Uvicorn
- SQLAlchemy
- Pydantic
- Jinja2
- Vanilla JavaScript
- SQLite
- Docker Compose

## Environment

- **Production**: `hub.alindra.my.id` (Digunakan sebagai environment production tunggal saat ini)

## Runtime

```text
Cloudflare Tunnel yang sudah tersedia
        ↓
10.10.4.200:${HOST_PORT}
        ↓
Docker container :8000
        ↓
FastAPI
        ↓
SQLite + uploads di /app/data
```

Project tidak menjalankan Nginx, Caddy, Traefik, atau cloudflared container.

## Docker

Compose mengikat port host ke IP local internal (misalnya 10.10.4.200) agar tidak terekspos langsung ke public network tanpa firewall/tunnel:

```yaml
10.10.4.200:${HOST_PORT}:8000
```

Jangan mengubah menjadi public bind tanpa alasan.

## Persistence

Docker volume:

```text
paralife_ai_data:/app/data
```

Berisi:

- `kendali.db`
- `uploads/`

## Aturan deployment

Perubahan source/dependency:

```bash
docker compose build --no-cache paralife-ai
docker compose up -d --force-recreate paralife-ai
```

Perubahan `.env` runtime:

```bash
docker compose up -d --force-recreate paralife-ai
```

Jangan pernah menjalankan:

```bash
docker compose down -v
```

## Static asset cache

Gunakan nama asset versioned:

```text
app-YYYYMMDD-rN.js
app-YYYYMMDD-rN.css
```

Update template bersamaan dengan asset untuk menghindari browser atau Cloudflare memakai file lama.

## Auth

- single account
- Argon2 password hash
- server-side session
- HttpOnly cookie
- Secure cookie pada HTTPS
- CSRF untuk mutation
- login rate limit
