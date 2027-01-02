<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# SiJAR — Panduan Agen (always-loaded)

Index tunggal. Baca dokumen on-demand sesuai peta routing. Definisi kanonik ada di dokumen tujuan; jangan menduplikasi aturan lengkap di file lain.

## Perintah

- Wajib setelah perubahan: `npm run typecheck` → `npm run lint` → `npm run build` → `npm run docs:check`.
- Schema berubah: `npm run db:generate` → `npm run db:migrate` → update `docs/database-concept.md`.
- `npm run docs:check` memeriksa sinkronisasi otomatis: permission, enum, tabel, route, audit action, tautan dokumen, dan file wajib. Ini guard struktural; update semantik dokumen tetap wajib manual.
- Lainnya: `npm run dev`, `npm run start`, `npm run db:push`, `npm run db:seed`, `npm run db:studio`. Setup & akun seed: `README.md`.

## Stack

Next.js 16.4.6 (App Router, Server Components, Server Actions) · React 19.3.1 · Tailwind CSS 4 · Auth.js v5 (`next-auth@beta`, Credentials, JWT 7 hari) · Drizzle ORM + Neon PostgreSQL · Zod · lucide-react · bcryptjs · exceljs · `or-tools-wasm`.

## Konvensi Global (WAJIB)

- Auth/RBAC: Auth.js v5 Credentials + JWT. Jangan jadikan `middleware`/`proxy` satu-satunya proteksi. Setiap Server Action wajib `assertPermission()` + cek kepemilikan resource. Matrix & aturan ownership: `docs/prd.md`.
- DB hanya melalui `data-access/*`. Jangan query langsung dari page/component. Jangan impor `data-access/*` di komponen client.
- Mutasi multi-tabel (jurnal+absensi, promosi, finalisasi/lock nilai, import massal, batch jadwal) wajib transaksi `getDbPool()`.
- Form: native `<form>` + Server Action + Zod (`lib/validators/*`); tipe dari `z.infer`. Tidak memakai react-hook-form.
- Tanggal "hari ini" memakai `Asia/Jakarta` (`lib/date.ts`); kolom `date` = string `YYYY-MM-DD`; `day_of_week` 1=Senin..7=Minggu.
- UI: komponen lokal `components/ui/*` + `components/domain/*`; primitives presentasional, data via props. Jangan tambah dependency UI baru tanpa update `docs/architecture.md`.
- Jangan commit `.env` atau secret. Pesan UI berbahasa Indonesia; jangan bocorkan detail DB/stack trace.
- **Sinkronisasi dokumen (wajib dalam task yang sama, bukan menyusul):**
  - Konsep/fitur/permission/validasi bisnis berubah → `docs/prd.md` + `docs/implementation-status.md`.
  - Interaksi/komponen/alur UI berubah → `docs/ui-ux-concept.md`.
  - Struktur/pola kode/route/env/audit action berubah → `docs/architecture.md`.
  - Tabel/kolom/enum/constraint/invariant/transaksi/rumus berubah → `docs/database-concept.md`.
  - Setup/seed/deploy berubah → `README.md`; riwayat/keputusan lama → `docs/ARCHIVE.md`.
- Dokumentasi dianggap bagian dari definisi selesai: fitur/konsep yang berubah tanpa update dokumen terkait = task belum selesai. Jalankan `npm run docs:check` sebelum menutup task.

## Kebijakan Nonaktifkan vs Hapus

- **Nonaktifkan**: `is_active = false` (`deleted_at` tetap NULL); reversibel, tampil di filter Nonaktif.
- **Hapus**: hard delete hanya jika data belum dipakai; jika ada relasi server menolak (`ConflictError`, sarankan Nonaktifkan). Guard di `data-access/master.ts` dan `data-access/grading.ts`.
- Jangan pernah hard delete jurnal, absensi, atau nilai final. Enrollment memakai soft delete. Audit log boleh dihapus Admin (`delete:audit_log`, audit `audit.delete`/`audit.purge`).
- Semua `*.activate` / `*.deactivate` / `*.delete` diaudit dalam transaksi yang sama. Guard relasi lengkap: `docs/database-concept.md`.

## Invariant Kritis

- `students` tidak punya `class_id`; kelas lewat `student_enrollments` (unik `(student_id, academic_year_id)`).
- Absensi exception-based: hanya ketidakhadiran disimpan (`SAKIT/IZIN/ALPA/DISPENSASI`); `HADIR` tidak disimpan.
- Jurnal unik per `(schedule_id, date)`; `journals.teacher_id` snapshot dari `schedules.teacher_id`.
- Satu tahun ajaran aktif dan satu semester aktif (partial unique index); semester aktif harus pada tahun ajaran aktif.
- Jadwal per semester; JP mapel (`class_subjects`) dan pembagian guru (`teaching_assignments`) per tahun ajaran.
- Total JP guru = JP mapel; guru wajib ada di `teacher_subjects`; total JP efektif kelas = kapasitas slot `LESSON` di `/jadwal/jam`.
- `session_patterns` = katalog opsi pola sesi global per JP guru; `teaching_assignments.session_sizes` = override manual opsional (NULL = ikut pola global). Generator wajib blok utuh berurutan + tiap sesi assignment di hari berbeda; pola feasible bila jumlah sesi ≤ hari aktif dan tiap sesi muat di jam berurutan.
- Jurnal, absensi, nilai final tidak boleh dihapus permanen.
- `schedules` memakai soft delete (`deleted_at`); query operasional wajib filter `deleted_at IS NULL`.

## Gotcha

- `getActiveSemester()` membutuhkan tahun ajaran aktif juga.
- Jurnal harus terikat jadwal; jika semester aktif belum punya jadwal, jurnal/monitoring kosong.
- Rekap absensi memakai enrollment saat laporan dibuat; siswa pindah kelas dapat membuat angka historis sedikit berbeda.
- `class_subjects` / `teaching_assignments` tidak per semester; guru berganti per semester perlu penyesuaian jadwal/assignment.
- Generator: heuristik dulu; jika masih ada slot kosong baru CP-SAT (`or-tools-wasm`, dynamic import). Generate ditolak bila solver `INFEASIBLE`/`UNKNOWN`; commit cek coverage penuh + rollback. Jangan hapus `serverExternalPackages` / `outputFileTracingExcludes` untuk `or-tools-wasm`.
- `schedules.period_start`/`period_end` harus merujuk nomor jam `LESSON` yang ada pada hari jadwal.

## Peta Routing Dokumentasi

| Jika mengerjakan… | Baca |
|---|---|
| Produk, scope, peran, permission, FR/acceptance | `docs/prd.md` |
| Tabel/kolom/constraint/invariant/transaksi/rumus nilai/guard hapus | `docs/database-concept.md` |
| UI/UX, komponen, token, state, a11y, alur layar | `docs/ui-ux-concept.md` |
| Struktur folder, layer, auth/RBAC mechanics, server action, import, audit, env, deploy, route & akses | `docs/architecture.md` |
| Status fitur, gap, next steps | `docs/implementation-status.md` |
| Riwayat keputusan/changelog/verifikasi lama (jarang) | `docs/ARCHIVE.md` |
| Implementasi aktual | `db/schema/*.ts`, `drizzle/*.sql`, `lib/permissions.ts`, `lib/validators/*`, `data-access/*`, `app/**/actions.ts` |

## Peta File Inti

| Kebutuhan | File |
|---|---|
| Master data + enrollment + mapping | `data-access/master.ts` |
| Jadwal + copy jadwal | `data-access/schedules.ts` |
| Editor jadwal interaktif + batch save | `data-access/schedule-editor.ts`, `components/domain/schedule-editor-workspace.tsx` |
| Susunan jam / hari aktif | `data-access/time-slots.ts`, `data-access/semester-days.ts` |
| Jurnal + absensi/rekap | `data-access/journals.ts` |
| Kurikulum + pembagian guru + pola sesi | `data-access/curriculum.ts`, `data-access/session-patterns.ts` |
| Generator jadwal (heuristik + CP-SAT) | `data-access/schedule-generation.ts`, `lib/schedule-generator/engine.ts`, `lib/schedule-generator/cp-sat.ts` |
| Kalender akademik / promosi / akun / audit | `data-access/calendar.ts`, `data-access/promotions.ts`, `data-access/account.ts`, `data-access/audit.ts` |
| Nilai + asesmen + skema + rumus | `data-access/grading.ts`, `lib/grading/calculate.ts` |
| Excel | `lib/excel/*` |
| Validasi form | `lib/validators/*` |
| Permission / DAL / audit | `lib/permissions.ts`, `lib/dal.ts`, `lib/audit.ts` |
| UI primitives / domain | `components/ui/*`, `components/domain/*` |
| Schema / migration | `db/schema/*.ts`, `drizzle/*.sql` |
