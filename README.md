# SiJAR

Sistem Informasi Akademik Sekolah (single-tenant). Satu input jurnal per pertemuan → riwayat mengajar, absensi, monitoring Waka Kurikulum, rekap lintas tahun, penilaian, kurikulum/generator jadwal, kalender akademik, dan kenaikan kelas.

## Stack

Next.js 16 (App Router, Server Components, Server Actions) · React 19 + Tailwind CSS 4 · Auth.js v5 (Credentials, JWT 7 hari) · Drizzle ORM + Neon PostgreSQL · Zod · exceljs · `or-tools-wasm`.

## Menjalankan

```bash
npm install
cp .env.example .env.local   # isi DATABASE_URL, AUTH_SECRET (openssl rand -base64 32)
npm run db:migrate
npm run db:seed
npm run dev                  # http://localhost:3000
```

Akun seed (password default `Admin123!`, dapat diubah via env `SEED_ADMIN_PASSWORD`):

| Email | Role |
|---|---|
| admin@sekolah.sch.id | Admin |
| waka@sekolah.sch.id | Waka Kurikulum + Guru |
| sari@sekolah.sch.id / andi@sekolah.sch.id | Guru |

Seed pilot: tahun ajaran aktif 2026/2027, semester GANJIL, 3 jurusan, 6 kelas, 26 mapel, 18 guru, 30 siswa dummy, 109 blok jadwal, 11 kategori asesmen default, skema nilai default.

## Scripts

`npm run dev` · `build` · `start` · `lint` · `typecheck` · `db:generate` · `db:migrate` · `db:push` · `db:seed` · `db:studio` · `docs:check`.

## Dokumentasi

- [`AGENTS.md`](./AGENTS.md) — entry point agen: perintah, konvensi global, invariant, routing dokumen.
- [`docs/prd.md`](./docs/prd.md) — produk, peran, permission, FR, NFR.
- [`docs/database-concept.md`](./docs/database-concept.md) — model data, constraint, invariant, transaksi.
- [`docs/ui-ux-concept.md`](./docs/ui-ux-concept.md) — design system, IA, perilaku UI, komponen.
- [`docs/architecture.md`](./docs/architecture.md) — struktur kode, auth/RBAC, server action, env, deploy, route.
- [`docs/implementation-status.md`](./docs/implementation-status.md) — status fitur, gap, next steps.
- [`docs/ARCHIVE.md`](./docs/ARCHIVE.md) — riwayat keputusan & verifikasi lama.

## Catatan deploy

- Vercel Hobby hanya untuk penggunaan non-komersial.
- Set `DATABASE_URL`, `AUTH_SECRET`, `AUTH_TRUST_HOST=true` di environment Vercel.
- Jalankan `npm run db:migrate` sebelum deploy.
