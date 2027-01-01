# Implementation Status — SiJAR

Terakhir diperbarui: 2027-01-01.

Dokumen ini mencatat apa yang sudah diimplementasikan, apa yang belum, dan batasan yang diketahui. Perbarui setiap menyelesaikan milestone.

---

## 1. Ringkasan

| Area | Status | Catatan |
|---|---|---|
| Fondasi Next.js 16 + Tailwind 4 | ✅ | App Router, Server Components, Server Actions |
| Pemeliharaan dependency | ✅ | Audit 2026-11-27: patch/minor diperbarui; major (`typescript`, `eslint`) ditunda, lihat `architecture.md` §1 |
| Auth.js v5 Credentials + JWT | ✅ | Session 7 hari, multi-role, login generik |
| Ubah password mandiri | ✅ | Verifikasi password lama, password baru minimal 8 karakter, audit log |
| RBAC matrix + ownership checks | ✅ | Permission matrix, cek kepemilikan jurnal/jadwal |
| Schema database + migration | ✅ | 30 tabel, enum, index, partial unique index |
| Seed data pilot | ✅ | Excel 2026/2027: 18 guru, 6 kelas, 26 mapel, 109 blok jadwal, siswa dummy |
| Master data CRUD | ✅ | Tahun ajaran, semester, jurusan, kelas, mapel, guru, siswa |
| Nonaktifkan & hapus permanen | ✅ | Nonaktif reversibel untuk master; hapus permanen dengan guard relasi + audit; jurnal/absensi/nilai final tidak dihapus |
| Reset password guru | ✅ | Admin reset ke `test1234` dari daftar guru, dengan konfirmasi + audit |
| Enrollment manual | ✅ | Create satuan/massal, edit kelas/status, pindah kelas massal, ubah status massal, reaktivasi, validasi tahun kelas |
| Mapping guru–mapel | ✅ | Tambah/hapus mapping + mapping massal satu guru banyak mapel |
| Jadwal CRUD + validasi bentrok | ✅ | Overlap guru/kelas, mapping mapel, ownership; batch save transaksional untuk editor interaktif; tombol Kosongkan Jadwal per semester (soft delete semua jadwal aktif, ditolak jika ada jadwal ber-jurnal, audit `schedule.delete_all`) |
| Editor jadwal interaktif (Admin/Waka) | ✅ | Workspace grid mingguan per kelas/guru: klik blok/slot kosong, inspector kanan, tambah, pindah (klik + drag-drop), tukar blok durasi sama, ubah JP/mapel/guru/kelas/ruang, pecah/gabung/hapus blok, staged changes + Undo/Redo + Batalkan + Simpan Perubahan batch, validasi bentrok/mapping/hari/jam di klien dan server; metrik live coverage/JP/capacity, sidebar coverage kelas & beban guru, panel Perlu Perhatian (bentrok, slot kosong, guru overload, JP target vs aktual, pola sesi target Global/Override vs aktual, jadwal di luar kurikulum); redirect commit generate ke `/jadwal` |
| Susunan jam & istirahat | ✅ | `time_slots` per hari: LESSON/BREAK/PRAYER, hari aktif per semester |
| Hari aktif per semester | ✅ | `semester_days` 7 baris, default Senin–Jumat, toggle dengan proteksi jadwal |
| Kurikulum kelas | ✅ | `class_subjects` (JP mapel per kelas) + `teaching_assignments` (pembagian JP guru + override sesi `session_sizes`) + `session_patterns` (opsi pola sesi global per JP guru, mis. 6 JP → `3+3`, `4+2`, `2+2+2`; tabel UI dikelompokkan per JP dan modal tambah/ubah menerima banyak pola satu per baris), tambah mapel massal via checklist, import Excel massal per tahun ajaran, validasi total, modal gabungan ubah JP + pembagian guru + sesi sehingga JP dapat diturunkan tanpa deadlock validasi, migrasi data lama menjadi katalog global lalu reset ke mode otomatis |
| Generator jadwal | ✅ | Readiness blokir jika total JP efektif kelas belum sama dengan kapasitas `/jadwal/jam` (kurang/lebih). Assignment memakai pola global sesuai JP guru atau override `session_sizes`; generator memilih salah satu opsi pola yang feasible dan menjadikannya blok utuh berurutan (strict, tidak dipecah). Total pola/override harus sama dengan JP guru dan minimal satu pola harus muat di hari berbeda dengan jam berurutan yang memadai; JP tanpa pola fallback fleksibel dengan warning. Sesi dari assignment yang sama **wajib beda hari** (satu hari maksimal satu sesi) sebagai hard constraint di heuristik dan CP-SAT; urutan `sort_order` pola menjadi preferensi lunak. Heuristik greedy/restart/repair sebagai jalur cepat; jika masih ada slot kosong, fallback CP-SAT (`or-tools-wasm`) dengan model ringkas: variabel start blok sesi strict langsung dihubungkan ke coverage slot kelas (exactly one) dan bentrok guru (at most one), tanpa variabel x per assignment strict; assignment fleksibel tetap memakai variabel x + batas berurutan. Pemilihan opsi pola dimodelkan eksplisit dengan penalti ringan urutan pola. Generate ditolak bila solver `INFEASIBLE`/`UNKNOWN` dengan status dan alasan yang dibedakan; jika `INFEASIBLE` dengan sesi strict, dijalankan diagnosa relaksasi sesi fleksibel untuk menemukan penyebab. Commit memvalidasi coverage penuh. Draft `schedule_runs` menyimpan `selectedPatterns` yang ditampilkan sebagai analitik: metrik ringkas, distribusi pola, ringkasan per kelas, dan detail per kelas (mapel, guru, JP, pola, sesi, sumber Global/Override), serta audit `schedule.run.create`; error terakhir generate disimpan di `schedule_generation_errors` per semester, tampil persisten di `/jadwal/generate`, dan dihapus otomatis setelah generate berhasil; audit `schedule.run.failed`. Pratinjau per kelas/per hari dengan `X/Y JP`, status solver, commit/cancel, hapus riwayat `DRAFT`/`CANCELLED` |
| Kalender akademik | ✅ | `semester_calendar_events` rentang tanggal, validasi overlap, state libur di dashboard & monitoring |
| Penilaian siswa | ✅ P0 | Kategori asesmen bermode wajib, skema bobot per semester + mapel, asesmen formatif/sumatif dengan filter kategori, grid nilai, rekap komponen, finalisasi snapshot, lock/unlock, audit, unduh nilai akhir `.xlsx` setelah `FINAL`/`LOCKED` |
| Rapor atau akses siswa/orang tua | ⛔ di luar scope | Rapor dicetak/diinput di luar aplikasi; aplikasi menyediakan rekap nilai akhir per kelas untuk input rapor. Akses siswa/orang tua tidak diperlukan. |
| Rekap nilai per kelas (export rapor) | ✅ P1 | Matriks nilai akhir semua mapel per kelas dari snapshot finalisasi, sheet Status Finalisasi + Detail Komponen, akses Admin/Waka (semua kelas) dan wali kelas (kelasnya), unduh `.xlsx` |
| Copy jadwal & jam | ✅ P1 | Pilih semester sumber, salin jam per hari jika tujuan kosong, mapping kelas naik tingkat, lewati bentrok, audit; shortcut salin jam dari semester lain di `/jadwal/jam` saat semester tujuan belum punya jam |
| Kalender jadwal responsif | ✅ | Guru: grid baris per hari dengan susunan jam per hari dan tab hari mobile. Admin/Waka: editor jadwal interaktif grid mingguan per kelas/guru |
| Export jadwal Excel matriks | ✅ P1 | Builder `.xlsx` satu sheet: kolom hari/jam/waktu + pasangan Mapel–Guru per kelas, baris istirahat/sholat ter-merge, label hari vertikal; kolom `CEK GURU` berisi rumus per baris yang menandai `DUPLIKAT` bila ada guru sama di satu baris, plus conditional formatting merah pada sel guru duplikat. Akses Admin/Waka (`manage:jadwal`) |
| Jurnal + absensi atomik | ✅ | Satu transaksi, exception-based attendance |
| Dashboard guru | ✅ | Jadwal hari ini + status jurnal |
| Monitoring Waka/Admin | ✅ | Coverage, daftar belum diisi, filter |
| Riwayat/detail jurnal | ✅ | Daftar hadir lengkap, statistik |
| Rekap absensi + Excel analitik | ✅ | Filter tanggal/kelas/mapel, batas guru, sheet ringkasan/per kelas/per mapel/kelas-mapel/detail siswa/siswa-mapel |
| Naik kelas | ✅ | Pratinjau, commit atomik, cancel, audit |
| Audit log | ✅ | Jadwal, promosi, aktivasi tahun/semester, ubah password, penilaian (finalisasi/lock/unlock) |
| Responsive AppShell | ✅ | Sidebar desktop, drawer mobile |
| Branding & ikon aplikasi | ✅ | Logo SVG (mark + lockup), favicon ICO, apple-touch-icon, ikon PWA 192/512 + maskable, manifest, integrasi sidebar/login |
| Toast & modal feedback | ✅ | Toast global di pojok kanan atas (di atas modal), form tambah/edit di modal, konfirmasi aksi di modal |
| Bantuan in-app | ✅ | Tooltip singkat pada menu sidebar + popover "Cara kerja halaman ini" di header untuk tiap halaman |
| Cache Components | ⛔ sengaja dimatikan | Dashboard dynamic |
| Pencarian, filter, sorting server-side | ✅ | Master, jadwal, jurnal, rekap, audit, promosi |
| Pagination server-side + per-page | ✅ | Default 20, opsi 10/20/50/100 |
| Tabel non-paginated tinggi terbatas | ✅ | Max-height `65vh` + sticky header pada daftar kehadiran jurnal, rekap nilai, input nilai asesmen, daftar kelas-mapel, kurikulum, kalender, pratinjau promosi, dan rekap per kelas |
| Grouping daftar | ✅ | Jadwal per hari, jurnal per tanggal, rekap per kelas, jam per jenis |
| Bulk aksi | ✅ | Enrollment massal + ubah status massal; mapping mapel massal; status aktif/nonaktif siswa massal |
| Import Excel siswa | ✅ P1 | Template `.xlsx` + kolom Kelas opsional, import siswa + enrollment transaksional, validasi baris, audit |
| Import Excel kurikulum | ✅ | Template `.xlsx` (Kelas, Kode Mapel, Nama Mapel, JP), cocokkan kelas tahun terpilih + kode mapel aktif, duplikat dijumlahkan, upsert `class_subjects` transaksional dengan proteksi JP guru, audit, unduh template ber-permission |
| Download Excel siswa & guru | ✅ | Route handler `.xlsx` mengikuti filter aktif (tahun ajaran, kelas, gender, status, enrollment, mapel, pencarian) dan urutan tampilan; tanpa pagination |
| Override promosi per siswa | ❌ P1 | Mapping per kelas; backend mendukung status per enrollment |
| Edit jurnal window 7 hari | ❌ P1 | Saat ini tanpa batas |

---

## 2. File Map

### Auth & shell

- `lib/auth.ts` — konfigurasi Auth.js.
- `lib/dal.ts` — `getCurrentUser`, `requirePermission`, `assertPermission`.
- `lib/permissions.ts` — permission matrix.
- `types/next-auth.d.ts` — augmentasi session/JWT.
- `app/(auth)/login/*` — halaman dan form login.
- `app/api/auth/[...nextauth]/route.ts` — handler Auth.js.
- `components/domain/app-shell.tsx` — navigasi per role.
- `app/(app)/layout.tsx` — guard session + shell.
- `app/(app)/actions.ts` — logout.
- `app/(app)/akun/password/*` — halaman + server action ubah password.

### Database

- `db/schema/enums.ts`
- `db/schema/auth.ts`
- `db/schema/academic.ts`
- `db/schema/curriculum.ts` — `class_subjects`, `teaching_assignments`
- `db/schema/scheduling.ts` — jadwal, jurnal, absensi, `time_slots` per hari, `semester_days`, `schedule_runs`, `semester_calendar_events`
- `db/schema/grading.ts` — `assessment_categories`, `grading_schemes`, `assessments`, `grade_entries`, `final_grades`
- `db/schema/audit.ts`
- `db/schema/index.ts`
- `db/seed.ts` — seed pengguna/data pilot + seed idempotent kategori dan skema nilai default
- `drizzle/0000_*.sql` — migration awal.
- `drizzle/0002_*.sql` — hari aktif, jam per hari, kurikulum, generator, kalender (termasuk backfill).
- `drizzle/0003_grading_assessment.sql` — enum dan tabel penilaian.
- `drizzle/0004_real_luminals.sql` — mode kategori wajib + unique `(nama, mode)`.
- `drizzle/0005_category_modes_backfill.sql` — backfill kategori ambigu.
- `lib/db.ts` — lazy HTTP dan Pool.
- `lib/audit.ts` — helper audit.
- `lib/excel/students.ts` — template dan parser import siswa `.xlsx`.
- `lib/excel/curriculum.ts` — template dan parser import kurikulum kelas `.xlsx`.
- `db/seed-data/kurikulum-2026-2027.ts` — data normalisasi JP mapel 2026/2027 (hasil olah `JUMLAH MAPEL.xlsx`).
- `lib/excel/attendance-recap.ts` — builder workbook laporan analitik rekap absensi (ringkasan, per kelas, per mapel, kelas–mapel, detail siswa, siswa–mapel, metodologi).
- `lib/excel/final-grades.ts` — builder workbook daftar nilai akhir rapor dari snapshot `final_grades`.
- `lib/excel/final-grades-matrix.ts` — builder workbook rekap nilai per kelas (Rekap Nilai, Status Finalisasi, Detail Komponen).
- `lib/excel/schedule-timetable.ts` — builder workbook jadwal pelajaran matriks per kelas dengan rumus validasi guru duplikat per baris.
- `app/(app)/jadwal/export/route.ts` — unduh jadwal pelajaran `.xlsx` per semester (Admin/Waka).
- `app/(app)/admin/siswa/template/route.ts` — unduh template import siswa.
- `app/(app)/kurikulum/template/route.ts` — unduh template import kurikulum.
- `app/(app)/rekap/absensi/export/route.ts` — unduh laporan rekap absensi `.xlsx`.
- `app/(app)/nilai/[classId]/[subjectId]/export/route.ts` — unduh nilai akhir `.xlsx` (hanya `FINAL`/`LOCKED`).

### Data access

- `data-access/master.ts` — master data + enrollment + mapping.
- `data-access/schedules.ts` — jadwal, monitoring, form context, copy jadwal + susunan jam antar semester.
- `data-access/time-slots.ts` — susunan jam per hari, istirahat, sholat, validasi overlap, seed/salin per hari.
- `data-access/semester-days.ts` — hari aktif per semester + proteksi nonaktif hari berjadwal.
- `data-access/curriculum.ts` — JP mapel per kelas, pembagian guru + override sesi per guru, validasi total JP.
- `data-access/session-patterns.ts` — katalog Pola Sesi Global per JP guru (CRUD + audit + normalisasi urutan ukuran).
- `data-access/grading.ts` — kategori, skema bobot, asesmen, grid nilai, rekap komponen, absensi, finalisasi/lock/unlock, rekap nilai per kelas (matriks untuk rapor).
- `lib/grading/calculate.ts` — rumus murni nilai formatif/sumatif/absensi/final.
- `lib/validators/grading.ts` — schema Zod kategori, skema, asesmen, nilai, finalisasi/unlock.
- `data-access/schedule-generation.ts` — readiness, draft run, commit/cancel; generate ditolak jika masih ada JP yang tidak dapat ditempatkan dengan status solver dan alasan yang dibedakan (termasuk diagnosa relaksasi sesi), dan commit memvalidasi ulang konflik, mapping, serta coverage penuh (rollback bila ada jam kosong). Kapasitas 0 JP, total JP efektif kelas yang belum sama dengan kapasitas `/jadwal/jam`, dan total sesi guru yang tidak sama dengan JP guru ditandai error.
- `data-access/calendar.ts` — event libur/ujian, lookup tanggal, hitung jurnal dalam rentang.
- `data-access/journals.ts` — simpan jurnal, detail, rekap (paged, total, per kelas, analitik per kelas/mapel/siswa).
- `data-access/promotions.ts` — pratinjau, commit, cancel, riwayat.
- `data-access/account.ts` — ubah password akun sendiri.
- `data-access/audit.ts` — list audit.

### UI

- `components/ui/*` — primitives lokal: button, card, form, badge, table, alert, stat, action-form, confirm-submit, submit-button, navigation-submit-button, toast, flash-toast, modal, modal-form, filter-bar, search-field, sortable-head, sort-links, pagination, list-query-hidden. `Table` mendukung `containerClassName`/`TABLE_SCROLL_CLASS` (max-height) dan `TableHeader sticky`.
- `components/domain/logo.tsx` — `LogoMark` dan `Logo` (mark + wordmark) untuk sidebar dan login.
- `public/brand/*` — sumber SVG logo; `public/icons/*` — ikon PWA turunan; `app/icon.svg`, `app/favicon.ico`, `app/apple-icon.png`, `app/manifest.ts`.
- `lib/pagination.ts` — parse page/perPage/sort, normalisasi metadata pagination, builder URL list.
- `components/domain/attendance-form.tsx` — form jurnal + absensi client.
- `components/domain/schedule-card.tsx` — kartu jadwal guru.
- `components/domain/teaching-calendar.tsx` — kalender baris per hari, tiap hari memakai jam sendiri.
- `lib/schedule-generator/engine.ts` — orkestrasi generator: heuristik greedy/penalty/randomized restart/repair, lalu fallback CP-SAT bila masih ada slot kosong; merge blok berurutan.
- `lib/schedule-generator/cp-sat.ts` — model CP-SAT via `or-tools-wasm`: `addExactlyOne` per slot kelas, demand/window/teacher constraints, hint dari heuristik, batas waktu + status solver.
- `lib/schedule-generator/types.ts` — tipe input/output generator + `GeneratorSolverInfo`.
- `components/domain/bulk-class-subjects-form.tsx` — checklist mapel + JP per baris untuk tambah massal.
- `app/(app)/kurikulum/*` — halaman + action JP mapel (satuan & massal), import Excel, pembagian guru, override sesi per guru, & Pola Sesi Global.
- `app/(app)/kurikulum/template/route.ts` — unduh template import kurikulum `.xlsx`.
- `scripts/export-kurikulum-import.ts` & `scripts/import-kurikulum.ts` — generator file import dan eksekusi import data 2026/2027.
- `app/(app)/jadwal/generate/*` — halaman + action readiness, pratinjau, commit/cancel.
- `app/(app)/kalender-akademik/*` — halaman + action event kalender dan aksi cepat tandai libur.
- `app/(app)/nilai/*` — daftar nilai, detail asesmen, grid input, skema, kategori, action finalisasi/lock, rekap nilai per kelas + export.
- `components/domain/assessment-fields.tsx` — form asesmen client dengan filter kategori per mode.
- `lib/grading/calculate.ts` — perhitungan nilai murni.
- `drizzle/0003_grading_assessment.sql` — migration tabel penilaian.
- `drizzle/0004_real_luminals.sql` — mode kategori wajib + unique nama/mode.
- `drizzle/0005_category_modes_backfill.sql` — backfill kategori ambigu.

### Routes

| Route | Akses |
|---|---|
| `/login` | publik |
| `/dashboard` | semua user login |
| `/akun/password` | semua user login |
| `/jadwal` | semua (guru: jadwal sendiri; Admin/Waka: kelola semua) |
| `/jadwal/jam` | Admin, Waka (`manage:jadwal`) |
| `/jadwal/generate` | Admin, Waka (`manage:jadwal`) |
| `/jadwal/export` | route handler Excel jadwal pelajaran (`.xlsx`, `manage:jadwal`) |
| `/kurikulum` | Admin, Waka (`manage:kurikulum`) |
| `/kurikulum/template` | Admin, Waka (`manage:kurikulum`) |
| `/kalender-akademik` | Admin, Waka (`manage:kalender_akademik`) |
| `/jurnal` | semua (guru: milik sendiri) |
| `/jurnal/isi/[scheduleId]` | guru pemilik atau Admin |
| `/jurnal/[id]` | guru pemilik, Admin, Waka |
| `/nilai` | semua (guru: kelas-mapel sendiri; Admin/Waka: semua) |
| `/nilai/[classId]/[subjectId]` | guru pengampu, wali kelas, Admin, Waka |
| `/nilai/[classId]/[subjectId]/export` | route handler Excel nilai akhir (`.xlsx`, hanya `FINAL`/`LOCKED`) |
| `/nilai/asesmen/[assessmentId]` | guru pengampu, Admin (Waka read-only kecuali mengajar) |
| `/nilai/rekap` | Admin/Waka (semua kelas) & wali kelas (kelasnya) — `read:rapor` + kepemilikan |
| `/nilai/rekap/export` | route handler Excel rekap nilai per kelas (`.xlsx`) |
| `/nilai/skema` | Admin, Waka (`manage:grading_scheme`) |
| `/nilai/kategori` | Admin, Waka (`manage:assessment_categories`) |
| `/rekap/absensi` | semua (guru: kelas diajar) |
| `/rekap/absensi/export` | route handler Excel (`.xlsx`) |
| `/guru-mapel` | Admin, Waka |
| `/promosi` | Admin (commit), Waka (preview) |
| `/audit` | Admin, Waka |
| `/admin/*` | Admin |
| `/admin/siswa/export` | route handler Excel data siswa sesuai filter (`.xlsx`, `manage:master_data`) |
| `/admin/guru/export` | route handler Excel data guru sesuai filter (`.xlsx`, `manage:master_data`) |

---

## 3. Environment dan Menjalankan

```bash
cp .env.example .env.local
# isi DATABASE_URL dan AUTH_SECRET
npm install
npm run db:migrate
npm run db:seed
npm run dev
```

Generate ulang migration setelah mengubah schema:

```bash
npm run db:generate
npm run db:migrate
```

Akun seed (password default `Admin123!`, dapat diubah lewat env):

| Email | Role |
|---|---|
| `admin@sekolah.sch.id` | ADMIN |
| `waka@sekolah.sch.id` | WAKA_KURIKULUM + GURU |
| `aan@sekolah.sch.id` … `zalfa@sekolah.sch.id` | GURU (18 akun, pola `<nama>@sekolah.sch.id`) |
| `purwana@sekolah.sch.id` | GURU (wali kelas 10 TSM, tanpa jadwal mengajar) |

Email admin mengikuti `SEED_ADMIN_EMAIL` jika diisi (default `admin@sekolah.sch.id`); password mengikuti `SEED_ADMIN_PASSWORD` (default `Admin123!`).

Seed membuat tahun ajaran aktif 2026/2027, semester GANJIL aktif, 3 jurusan, 6 kelas (10/11 TSM/TKJ/LPB tanpa rombel), 26 mapel, 18 guru, 30 siswa dummy, hari aktif Senin–Jumat, 13 susunan jam (11 JP + 2 istirahat) direplikasi untuk hari 1–5, 109 blok jadwal, `class_subjects`/`teaching_assignments` yang diturunkan dari blok jadwal, satu jurnal contoh, 11 kategori asesmen default (mode wajib; Praktik/Proyek/Lainnya tersedia untuk formatif dan sumatif), dan skema nilai default 10/40/50 untuk 26 mapel.

---

## 4. Verifikasi

Sudah dijalankan:

```bash
npm run typecheck   # lulus
npm run lint        # lulus (0 error)
npm run build       # lulus
npm run db:generate # migration 0001 time_slots berhasil dibuat
npm run db:seed     # seed Excel 2026/2027 dijalankan pada database terhubung
```

Build terakhir juga memverifikasi route `/jadwal`, `/jadwal/jam`, `/jadwal/generate`, `/kurikulum`, `/kalender-akademik`, `/nilai`, `/nilai/[classId]/[subjectId]`, `/nilai/asesmen/[assessmentId]`, `/nilai/skema`, dan `/nilai/kategori`.

Generator & kalender (2026-11-27): `npm run db:generate` menghasilkan `drizzle/0002_*.sql` (ditambah backfill manual untuk `time_slots.day_of_week` dan `semester_days`). `npm run typecheck`, `npm run lint`, dan `npm run build` lulus. Migration belum dijalankan pada database nyata; jalankan `npm run db:migrate` lalu `npm run db:seed` pada database kosong untuk verifikasi alur penuh.

Penilaian siswa (2026-11-27): `npm run db:generate` menghasilkan `drizzle/0003_grading_assessment.sql`, `drizzle/0004_real_luminals.sql`, dan `drizzle/0005_category_modes_backfill.sql`; `npm run db:migrate` sudah dijalankan. `npm run db:seed` idempotent memastikan 11 kategori dan skema default tersedia pada database yang sudah berisi pengguna. Kategori kini wajib bermode; form asesmen memfilter kategori sesuai mode dan server menolak kombinasi yang tidak cocok. `npm run typecheck`, `npm run lint` (0 warning/error), dan `npm run build` lulus. Smoke test database terhubung juga lulus: membuat asesmen formatif + sumatif, mengisi nilai seluruh siswa, menghitung ringkasan, finalisasi, lock, dan unlock; data uji dibersihkan setelahnya.

Audit dependency 2026-11-27 (Next.js `16.4.6`, React `19.3.1`, `@types/node` `^24`) juga lulus `typecheck`, `lint` (0 error), dan `build`. Detail paket yang diperbarui dan major yang ditunda ada di `architecture.md` §1 "Pemeliharaan dependency".

Generator CP-SAT (2026-11-30): menambahkan dependency `or-tools-wasm` dan fallback CP-SAT untuk menjamin tidak ada jam kosong. `npm run typecheck`, `npm run lint`, dan `npm run build` lulus. Uji langsung modul CP-SAT: data feasible → `OPTIMAL` (semua slot terisi), data bentrok guru → `INFEASIBLE`. `next.config.ts` memakai `serverExternalPackages` + `outputFileTracingExcludes` sehingga function hanya membawa WASM CP-SAT (~18 MB) dan tidak semua solver OR-Tools. Belum diuji end-to-end pada deployment Vercel; aktifkan Fluid compute dan pantau Active CPU (kuota Hobby 4 jam/bulan).

Seed sudah dijalankan pada database yang terhubung. Sebelum pilot, uji:

1. Login tiap role, termasuk akun guru hasil seed.
2. Alur jurnal end-to-end.
3. Commit/cancel promosi pada data uji.
4. Export Excel rekap absensi (buka di Excel/LibreOffice, cek formula persentase dan filter).
5. Penilaian: atur skema, buat kategori/asesmen formatif + sumatif, input nilai, pastikan finalisasi diblokir saat komponen kosong, lalu finalisasi/lock/unlock.
6. Pastikan guru lain tidak bisa membuka/mengubah nilai kelas-mapel yang bukan jadwalnya.
7. Kategori: buat nama sama untuk Formatif dan Sumatif (berhasil), nama sama dengan mode sama (ditolak), lalu pastikan form asesmen hanya menampilkan kategori sesuai mode.

---

## 5. Batasan dan Gap

1. **Promosi**: mapping dihitung per kelas; belum ada UI override per siswa. Backend menyimpan status per enrollment dan enum sudah mendukung `TRANSFERRED`/`DROPPED_OUT`.
2. **Rekap absensi**: halaman hanya menampilkan siswa dengan minimal satu catatan tidak hadir. Export Excel memuat seluruh siswa aktif pada kelas yang memiliki sesi (termasuk yang selalu hadir) agar persentase kehadiran bisa dihitung.
3. **Metrik kehadiran**: `attendance_records` hanya menyimpan ketidakhadiran. Kehadiran dihitung sebagai sesi × siswa aktif dikurangi ketidakhadiran, memakai enrollment saat laporan dibuat; siswa yang pindah/keluar di tengah periode dapat membuat angka sedikit berbeda dari kondisi historis.
4. **Validasi bentrok**: dilakukan di application layer, bukan exclusion constraint PostgreSQL. Untuk konkurensi tinggi, pertimbangkan constraint `btree_gist` atau advisory lock.
5. **Session**: JWT tidak dicek ulang ke DB setiap request. Menonaktifkan user mencegah login baru, tetapi session lama tetap valid sampai 7 hari.
6. **Import guru** belum ada; import siswa dan kurikulum sudah tersedia dalam format Excel.
7. **Testing otomatis** belum ada. Verifikasi saat ini typecheck, lint, build, dan uji manual.
8. **Notifikasi** hanya banner dashboard; belum ada notifikasi in-app persisten.
9. **UI primitives** lokal, bukan paket shadcn/ui/Radix. Dialog memakai `window.confirm`.
10. **Timezone**: tanggal hari ini memakai `Asia/Jakarta`; server dan DB harus konsisten menggunakan date string.
11. **Filter status master data**: aksi nonaktifkan master (jurusan, kelas, mapel, kategori) kini hanya mengubah `is_active`, sehingga baris tetap muncul pada filter Nonaktif dan dapat diaktifkan kembali. Baris lama yang sudah terlanjur soft-deleted sebelum perubahan ini tetap tersembunyi (tidak ada filter Arsip/Pulihkan); perlu script restore bila ingin memunculkannya.
12. **Susunan jam**: sudah per hari; belum ada pola per pekan (mis. pekan ujian) atau penyalinan jam ke seluruh hari sekaligus selain per hari.
13. **Kalender**: menampilkan jadwal per hari, belum menampilkan status jurnal per tanggal. Status jurnal tetap dilihat di dashboard/jurnal.
14. **Generator**: heuristik greedy/restart sebagai jalur cepat + fallback CP-SAT (`or-tools-wasm`) dengan hard constraint tiap slot kelas terisi. Assignment memakai opsi Pola Sesi Global sesuai JP guru atau override `session_sizes` (strict, tidak dipecah; total sesuai JP guru; tiap sesi berurutan dalam satu hari; sesi dari assignment yang sama wajib di hari berbeda; pemilihan salah satu opsi pola feasible; urutan pola menjadi preferensi lunak/objective). JP tanpa pola global dan tanpa override memakai fallback fleksibel dengan warning. Total JP efektif tiap kelas wajib sama dengan kapasitas `/jadwal/jam`; jika konfigurasi tidak feasible (mis. bentrok guru atau semua pola tidak muat), generate ditolak dengan status solver dan diagnosa relaksasi, bukan menghasilkan blok terpecah/jam kosong. Belum ada optimasi preferensi guru/jam yang lengkap, batas pertemuan per hari, larangan jam terakhir, ketersediaan guru, ruang, atau menimpa jadwal lama yang belum berjurnal. CP-SAT dijalankan sinkron dengan batas `timeLimitSeconds` (default 20) agar aman di Vercel Hobby.
15. **Kalender akademik**: berbasis tanggal, bukan pola mingguan. Penandaan retroaktif tidak menghapus jurnal dan tidak mengubah rekap absensi; coverage historis tidak disimpan sebagai snapshot.
16. **Nomor jam**: `schedules.period_start`/`period_end` harus mengacu nomor jam yang ada pada hari jadwal agar blok tampil pada posisi waktu yang tepat. Jika tidak ada, kalender memakai perkiraan slot terdekat.
17. **Bulk lintas halaman**: seleksi massal enrollment hanya berlaku untuk baris pada halaman aktif, belum lintas seluruh hasil filter.
18. **Dependency major tertunda**: `typescript` (5 → 7) dan `eslint` (9 → 10) belum di-upgrade karena butuh migrasi konfigurasi dan verifikasi terpisah. `next-auth` tetap di v5 beta (bukan v4 stable) sesuai keputusan arsitektur.
19. **Penilaian — remedial**: kolom `remedial_score` sudah ada, tetapi belum dipakai dalam rumus nilai akhir dan belum ada UI input remedial.
20. **Penilaian — predikat/deskripsi**: `kktp` tersimpan di skema, tetapi predikat dan deskripsi rapor belum dihitung/diisi otomatis.
21. **Penilaian — rapor**: cetak/PDF rapor dan akses siswa/orang tua di luar scope. Aplikasi menyediakan **rekap nilai akhir per kelas** (`/nilai/rekap`) sebagai sumber input rapor eksternal.
22. **Penilaian — absensi**: total sesi dihitung dari seluruh jurnal kelas-mapel pada semester. Siswa yang masuk di tengah semester dapat memiliki angka kehadiran lebih rendah karena sesi sebelum enrollment ikut dihitung.
23. **Penilaian — co-teaching**: satu asesmen memiliki satu `teacher_id`; guru tim belum didukung penuh. Waka/Admin dapat memfinalisasi, tetapi input nilai mengikuti jadwal masing-masing guru.
24. **Penilaian — import/export**: import nilai Excel belum tersedia; **rekap semua mapel per kelas** tersedia via `/nilai/rekap` (matriks nilai akhir + status finalisasi + detail komponen). Export nilai akhir per kelas-mapel tetap tersedia dan hanya untuk snapshot `FINAL`/`LOCKED`.
25. **Penilaian — testing**: rumus sudah dipisah di `lib/grading/calculate.ts`; unit test otomatis belum ditambahkan.

---

## 6. Next Steps yang Disarankan

1. Uji dengan Neon nyata dan perbaiki error runtime/migration.
2. Tambah override promosi per siswa (P1).
3. Tambah window edit jurnal 7 hari (P1).
4. Tambah import Excel guru (P1).
5. Tambah unit test untuk `lib/date.ts`, `lib/pagination.ts`, `lib/permissions.ts`, dan `data-access/promotions.ts`.
6. Perluas audit ke perubahan master data lain yang belum tercakup.
7. Tambah filter **Arsip** + **Pulihkan** untuk data yang sudah terlanjur soft-deleted sebelum kebijakan Nonaktif baru.
8. Tambah tampilan kalender berbasis tanggal (minggu tertentu + status jurnal) dan penanda libur pada kalender jadwal.
9. Tambah seleksi massal lintas halaman dan export hasil filter pada tabel master.
10. Tambah unit test untuk `lib/schedule-generator/engine.ts` dan data-access kurikulum/kalender.
11. Tambah unit test rumus penilaian (`lib/grading/calculate.ts`) untuk bobot, komponen kosong, kebijakan absensi, dan pembulatan.
12. (Di luar scope) Halaman rapor siswa/kelas, predikat/deskripsi, cetak PDF, dan akses orang tua. Aplikasi berhenti pada rekap nilai akhir per kelas untuk input rapor eksternal (`/nilai/rekap`).
13. Tambah import nilai, rekap semua mapel per kelas untuk wali kelas, dan dukungan guru tim (co-teaching) bila dibutuhkan.
14. Evaluasi remedial otomatis dan integrasi nilai ke promosi/kelulusan setelah kebijakan sekolah final.

