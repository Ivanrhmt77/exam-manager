# ExamManager — Client

Frontend ExamManager: Vite + React 19 + TypeScript + React Router + Tailwind CSS 4. Arsitektur dan aturan: `docs/SYSTEM_ARCHITECTURE.md` §2, `docs/UI_DESIGN.md`, dan `CLAUDE.md` di root repo.

## Menjalankan

Prasyarat: Node.js 22 LTS dan pnpm (`corepack enable`). API berjalan di `http://localhost:8000`.

```bash
pnpm install
pnpm dev
```

Aplikasi terbuka di `http://localhost:5173`. Alamat API diatur dengan `VITE_API_BASE_URL` (default `http://localhost:8000`).

## Perintah

| Perintah | Fungsi |
|---|---|
| `pnpm dev` | server pengembangan |
| `pnpm typecheck` | pemeriksaan TypeScript |
| `pnpm test` | tes Vitest |
| `pnpm build` | build produksi ke `dist/` |

## Docker

`docker compose up -d --build client` dari root repo membangun image nginx berisi hasil build dan menyajikannya di `http://localhost:3000`. `VITE_API_BASE_URL` dibaca saat build.
