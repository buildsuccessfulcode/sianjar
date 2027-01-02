# ARCHIVE — SiJAR

Riwayat keputusan, changelog, dan log verifikasi. **Bukan acuan implementasi aktif**; aturan aktif sudah tercermin di `docs/prd.md`, `docs/database-concept.md`, `docs/ui-ux-concept.md`, `docs/architecture.md`, dan `docs/implementation-status.md`.

## Dokumen Rencana yang Diarsipkan

- **Penilaian Siswa** (2026-10-29, difinalisasi 2026-11-27) — diimplementasikan penuh fase 1: kategori asesmen bermode, skema bobot per semester+mapel, asesmen formatif/sumatif, grid nilai, rekap komponen, snapshot `final_grades`, lock/unlock, audit, export nilai akhir & rekap per kelas. Keputusan final: formatif + sumatif masuk rapor; satu tabel `assessments` dengan `mode`; kategori dapat dikonfigurasi dengan mode wajib; bobot 0–100 total 100; kebijakan absensi `ALPA_ONLY` default / `ALL_ABSENCES`; finalisasi diblokir bila komponen berbobot belum lengkap; bobot internal asesmen opsional (default sama rata); unlock hanya Admin + alasan + audit; P5/PKL/UKK dan TP di luar fase 1.
- **Generator Jadwal & Konfigurasi Jam** (2026-11-27) — diimplementasikan: `class_subjects`, `teaching_assignments`, `session_patterns`, `semester_days`, `time_slots` per hari, `schedule_runs`, `semester_calendar_events`, engine heuristik + CP-SAT, `/kurikulum`, `/jadwal/generate`, `/kalender-akademik`. Alternatif yang ditolak: tabel `holidays` satu baris per tanggal, `is_holiday` pada `semester_days`, deteksi libur dari ketiadaan jurnal, sinkronisasi kalender eksternal.

## Redesain UI/UX (2027-01-02)

- Mengimplementasikan `docs/panduan_redesain_ui_ux_sijar.md` tanpa menambah dependency UI/Radix/react-hook-form: font Plus Jakarta Sans, token warna & status semantik global, `tabular-nums`, kepadatan tabel desktop, kontrol mobile `h-11`/`text-base`, navigasi role-adaptive (semua role memakai bottom nav 4 tab + `Menu` drawer full-menu identik desktop di `< lg`; sidebar ramping guru & sidebar ber-section Admin/Waka di `>= lg`), dashboard dua zona + filter cepat + holiday coverage `N/A`, form jurnal segmented pill + search + accordion + sticky action bar, editor jadwal split-pane dengan inspector collapsible 2 tab + floating staged bar, checklist readiness generator + alert bar draft, penilaian radio cards + banner status + filter belum dinilai + highlight KKTP + sticky kolom, modal konfirmasi promosi dry-run & unlock beralasan, empty state master dengan Reset Filter.
- Dokumentasi yang disinkronkan: `docs/ui-ux-concept.md`, `docs/prd.md`, `docs/architecture.md`, `docs/implementation-status.md`.

## Sejarah Migration

- `0000_*` — schema awal.
- `0001_*` — `time_slots`.
- `0002_*` — hari aktif, jam per hari, kurikulum, generator, kalender (termasuk backfill `time_slots.day_of_week` dan `semester_days`).
- `0003_grading_assessment.sql` — enum & 5 tabel penilaian.
- `0004_real_luminals.sql` — mode kategori wajib + unique `(nama, mode)`.
- `0005_category_modes_backfill.sql` — backfill kategori ambigu.
- `0006`–`0007` — kolom sesi per guru (override).
- `0008` — katalog `session_patterns`.
- `0009` — `schedule_generation_errors`.
- `0010` — partial unique index jadwal aktif (`deleted_at IS NULL AND is_active = true`).

## Keputusan Historis

- Waka Kurikulum **tidak** boleh eksekusi/cancel promosi (hanya Admin).
- Window edit jurnal 7 hari tetap P1; v1 tanpa batas.
- Wali kelas bukan role: `classes.homeroom_teacher_id`.
- Retensi data lulusan belum diputuskan; data tidak dihapus pada v1.
- Jurnal untuk KBM di luar jadwal tidak ada di v1.
- Predikat/deskripsi rapor, integrasi nilai ke promosi, dan akses siswa/orang tua adalah fase lanjutan.
- P5/PKL/UKK tidak dicampur ke tabel nilai mapel.
- Audit per sel nilai terlalu mahal; audit pada submit/finalisasi/unlock/import/perubahan skema.
- Fase 1 penilaian mulai dari tahun ajaran berjalan; data lama (jika diimpor) sebagai snapshot nilai akhir.
- Pilot disarankan 2–3 kelas & 3–5 mapel selama satu semester.

## Audit Dependency 2026-11-27

Patch/minor yang diperbarui: `next` 16.4.3→16.4.6, `eslint-config-next` 16.4.3→16.4.6, `react`/`react-dom` 19.3.0→19.3.1, `lucide-react` 1.61.0→1.81.0, `tailwindcss`/`@tailwindcss/turbopack` 4.3.3→4.3.5, `tailwind-merge` 3.7.0→3.7.1, `@neondatabase/serverless` 1.2.0→1.2.1, `ws` 8.22.0→8.23.0, `@types/react` 19.3.0→19.3.3, `@types/node` 20.19.43→24.19.4.

Major sengaja ditunda: `typescript` 5.9.3→7.0.2 (breaking compiler/plugin), `eslint` 9.39.5→10.15.0 (flat config), `next-auth` tetap v5 beta (bukan v4 stable).

## Log Verifikasi

- **Penilaian 2026-11-27**: generate migration 0003–0005; `db:migrate` dijalankan; seed idempotent memastikan 11 kategori + skema default; typecheck/lint/build lulus; smoke test DB (buat asesmen, isi nilai, hitung, finalisasi, lock, unlock) lulus.
- **Generator CP-SAT 2026-11-30**: `or-tools-wasm` fallback; uji langsung feasible→`OPTIMAL`, bentrok guru→`INFEASIBLE`; function hanya membawa WASM CP-SAT (~18 MB); belum diuji end-to-end di Vercel (aktifkan Fluid compute, pantau Active CPU).
- **Generator & kalender 2026-11-27**: migration 0002 + backfill; typecheck/lint/build lulus.
- **Audit dependency 2026-11-27**: typecheck/lint/build lulus.
- **Redesain UI/UX 2027-01-02**: `npm run typecheck`, `npm run lint`, `npm run build`, `npm run docs:check` lulus; tidak ada perubahan schema/migration/permission/route/audit action.
- **Verifikasi manual yang disarankan sebelum pilot**: login tiap role; alur jurnal end-to-end; commit/cancel promosi data uji; export Excel rekap absensi; penilaian lengkap (finalisasi diblokir saat komponen kosong); isolasi akses guru; kategori nama sama beda mode vs mode sama.

## Estimasi Kapasitas Neon Free (arsip)

Limit: 1 GB storage, 100 CU-hours/bulan, 5 GB egress, scale-to-zero 5 menit, history 6 jam. Estimasi nilai ~120–180 byte/baris: 5 asesmen/mapel/semester ±225k baris (±50–80 MB/tahun); 10 asesmen ±450k baris (±80–140 MB/tahun); 20 asesmen ±900k baris (±160–280 MB/tahun). Satu tahun pelajaran aman. Guardrail: bulk upsert per asesmen, query grid join tanpa N+1, jangan index `score`, pagination server-side, export dibatasi, pantau `pg_database_size`, jaga storage <70–80%, audit terbatas, tanpa file di DB, partitioning baru perlu >~5 juta baris.
