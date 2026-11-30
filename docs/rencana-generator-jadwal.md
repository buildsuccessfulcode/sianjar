# Rencana Generator Jadwal & Konfigurasi Jam — Bahan Diskusi

| Field | Value |
|---|---|
| Status | **DIIMPLEMENTASIKAN** — 2026-11-27; keputusan dipindahkan ke dokumen source of truth |
| Tanggal | 2026-11-27 |
| Konteks | Penambahan generator jadwal otomatis, JP mapel per kelas, pembagian JP ke guru, hari aktif per semester, dan susunan jam per hari |
| Dokumen terkait | [prd.md](./prd.md), [database-concept.md](./database-concept.md), [ui-ux-concept.md](./ui-ux-concept.md), [architecture.md](./architecture.md), [implementation-status.md](./implementation-status.md) |

> Dokumen ini mencatat rencana yang sudah disepakati untuk diimplementasikan. Setelah implementasi berjalan, keputusan dipindahkan ke dokumen source of truth (`prd.md`, `database-concept.md`, `ui-ux-concept.md`, `architecture.md`) dan `implementation-status.md`.

---

## 1. Ringkasan Eksekutif

Fitur generator jadwal **layak dan mungkin** ditambahkan. Fondasi yang sudah ada:

- `subjects`, `classes`, `departments`, `academic_years`, `semesters`
- `teacher_subjects` (izin guru mengajar mapel)
- `time_slots` (jam pelajaran/istirahat/sholat)
- `schedules` + validasi bentrok guru/kelas di application layer
- `copyScheduleData` sebagai mesin penyalinan jadwal antar semester
- Pola transaksi `getDbPool()`, audit log, dan Server Action + Zod

Yang belum ada: **input permintaan** (JP per mapel per kelas dan pembagian JP ke guru), **konfigurasi hari aktif**, **susunan jam per hari**, serta **engine generator + draft/commit**.

### 1.1 Keputusan desain yang sudah disepakati

| Aspek | Keputusan |
|---|---|
| JP mapel | Per kelas (`class_subjects`) |
| Pembagian guru | Per kelas + mapel (`teaching_assignments`), contoh MTK 8 JP = Guru A 4 + Guru B 4 |
| Susunan jam | Per hari (`time_slots.day_of_week`) |
| Hari aktif | Eksplisit per semester (`semester_days`), mendukung sekolah Senin–Sabtu |
| Total JP minggu | Diturunkan otomatis, bukan field terpisah |
| Hasil generate | Pratinjau `DRAFT`, lalu commit |
| Constraint awal | Dasar: tanpa bentrok, JP terpenuhi, mapel tersebar, batas JP berurutan |
| Kalender | Tetap tampilan minggu, diubah menjadi grid berbasis baris per hari |
| Hari libur berbasis tanggal | `semester_calendar_events` (rentang tanggal), dikelola ADMIN + WAKA_KURIKULUM, input retroaktif diizinkan dengan peringatan (§9) |

---

## 2. Kondisi Saat Ini vs Target

| Kebutuhan | Saat ini | Target |
|---|---|---|
| JP mapel per kelas | Tidak ada | `class_subjects.weekly_periods` |
| Pembagian JP ke guru | `teacher_subjects` hanya izin global | `teaching_assignments` per kelas+mapel |
| Jam & istirahat | `time_slots` satu susunan untuk semua hari | `time_slots` per hari |
| Hari aktif | Tidak ada | `semester_days` per semester |
| Generate jadwal | Manual / salin semester | Engine + pratinjau + commit |
| Kalender | Satu poros waktu semua hari | Grid baris, tiap hari punya kolom jam sendiri |

---

## 3. Model Data

### 3.1 `semester_days` — hari aktif per semester

| Kolom | Tipe | Constraint |
|---|---|---|
| `semester_id` | uuid | FK `semesters(id)` ON DELETE CASCADE |
| `day_of_week` | smallint | CHECK 1–7 |
| `is_active` | boolean | NOT NULL DEFAULT true |
| `created_at`, `updated_at` | timestamptz | NOT NULL DEFAULT now() |

- PK `(semester_id, day_of_week)`.
- Setiap semester memiliki 7 baris; default aktif Senin–Jumat, Sabtu/Minggu nonaktif.
- Sekolah yang sampai Sabtu cukup mengaktifkan Sabtu.
- Aturan:
  - Hari aktif wajib punya minimal satu slot `LESSON`; readiness generator menolak/memperingatkan jika belum.
  - Menonaktifkan hari yang sudah punya jadwal ditolak; jadwal harus dipindahkan/dihapus dulu.
  - Slot jam pada hari nonaktif disimpan tetapi diabaikan kalender/generator.
  - Jadwal manual hanya boleh dibuat pada hari aktif dan nomor jam yang tersedia di hari itu.

### 3.2 `time_slots` — tambah `day_of_week`

File: `db/schema/scheduling.ts`.

| Perubahan | Detail |
|---|---|
| Kolom baru | `day_of_week` smallint NOT NULL, CHECK 1–7 |
| Unique baru | `(semester_id, day_of_week, period_number) WHERE period_number IS NOT NULL` |
| Index baru | `(semester_id, day_of_week, start_time)` |
| Tetap | CHECK `end_time > start_time`; CHECK `LESSON` wajib `period_number` 1–20; `BREAK`/`PRAYER` tanpa nomor |

### 3.3 `class_subjects` — JP mapel per kelas

File baru: `db/schema/curriculum.ts`.

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `class_id` | uuid | FK `classes(id)` RESTRICT |
| `subject_id` | uuid | FK `subjects(id)` RESTRICT |
| `weekly_periods` | smallint | NOT NULL, CHECK 1–40 |
| `is_active` | boolean | NOT NULL DEFAULT true |
| `created_at`, `updated_at` | timestamptz | |

- UNIQUE `(class_id, subject_id)`; index `(subject_id)`.
- Berlaku per tahun ajaran kelas (dipakai kedua semester). Jika nanti perlu beda per semester, tambah `semester_id`.

### 3.4 `teaching_assignments` — pembagian JP ke guru

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `class_subject_id` | uuid | FK `class_subjects(id)` ON DELETE CASCADE |
| `teacher_id` | uuid | FK `users(id)` RESTRICT |
| `weekly_periods` | smallint | NOT NULL, CHECK 1–40 |
| `created_at`, `updated_at` | timestamptz | |

- UNIQUE `(class_subject_id, teacher_id)`; index `(teacher_id)`.
- Invariant aplikasi: `SUM(teaching_assignments.weekly_periods) = class_subjects.weekly_periods`.
- Guru wajib ada di `teacher_subjects` untuk mapel tersebut.

Contoh:

```text
class_subjects(10 TSM, MTK, 8)
teaching_assignments(class_subject, Guru A, 4)
teaching_assignments(class_subject, Guru B, 4)
```

Jika Guru A juga mengajar 10 TKJ, dibuat `class_subject` dan assignment terpisah untuk 10 TKJ.

### 3.5 `schedule_runs` — draft generator

File: `db/schema/scheduling.ts`; enum baru `schedule_run_status` di `db/schema/enums.ts`.

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `semester_id` | uuid | FK `semesters(id)` |
| `status` | enum `schedule_run_status` | `DRAFT`/`COMMITTED`/`CANCELLED`, default `DRAFT` |
| `created_by` | uuid | FK `users(id)` |
| `payload` | jsonb | draft rows + unscheduled + opsi |
| `summary` | jsonb | statistik |
| `committed_at`, `cancelled_at` | timestamptz | NULL |
| `created_at`, `updated_at` | timestamptz | |

Index `(semester_id, status)`, `(created_at)`.

### 3.6 `semester_calendar_events` — kalender libur

File: `db/schema/scheduling.ts`; enum `calendar_event_kind` di `db/schema/enums.ts`.

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `semester_id` | uuid | FK `semesters(id)` ON DELETE CASCADE |
| `start_date` | date | NOT NULL |
| `end_date` | date | NOT NULL |
| `name` | varchar(120) | NOT NULL |
| `kind` | enum `calendar_event_kind` | `HOLIDAY`/`EXAM`/`EVENT`/`OTHER`, default `HOLIDAY` |
| `affects_journal` | boolean | NOT NULL DEFAULT true |
| `note` | text | NULL |
| `created_by` | uuid | FK `users(id)` |
| `created_at`, `updated_at` | timestamptz | |

- CHECK `end_date >= start_date`. Libur sehari memakai `start_date = end_date`.
- Index `(semester_id, start_date, end_date)`.
- `affects_journal = true` berarti monitoring/coverage dikecualikan pada tanggal tersebut.
- `start_date` dan `end_date` wajib berada di dalam rentang semester.
- Rentang overlap dalam satu semester ditolak server agar lookup deterministik.
- Input retroaktif diizinkan (lihat §9.4).

### 3.7 ERD tambahan

```text
semesters ──< semester_days
semesters ──< time_slots (per day)
semesters ──< semester_calendar_events
classes ──< class_subjects >── subjects
class_subjects ──< teaching_assignments >── users(teacher)
semesters ──< schedule_runs
```

### 3.8 Invariant integritas

- Hari aktif harus punya ≥ 1 `LESSON`.
- Jumlah JP assignment = JP `class_subject`.
- Guru assignment harus ada di `teacher_subjects`.
- Total JP efektif per kelas = kapasitas JP per minggu (Σ slot `LESSON` per hari aktif di `/jadwal/jam`); kurang maupun lebih ditolak readiness.
- Beban guru per minggu ≤ kapasitas JP per minggu (peringatan).
- Tidak ada bentrok guru/kelas pada semester + hari + periode yang overlap.
- Nomor jam jadwal harus ada pada hari jadwal tersebut.
- Draft run tidak mengubah `schedules` sampai commit.
- Rentang event kalender tidak boleh overlap dan harus berada di dalam semester.
- Menandai libur tidak menghapus jurnal; jurnal existing tetap dihitung pada rekap absensi.

---

## 4. Total JP dan Ketersediaan

Tidak ada konfigurasi "total minggu" tersendiri; semuanya diturunkan:

```text
kapasitas_hari      = jumlah slot LESSON pada hari itu
kapasitas_minggu    = Σ kapasitas_hari untuk semua hari aktif
kebutuhan_kelas     = Σ class_subjects.weekly_periods
kebutuhan_guru      = Σ teaching_assignments.weekly_periods per guru
```

Validasi readiness:

- `kebutuhan_kelas = kapasitas_minggu` per kelas (kapasitas dari slot `LESSON` di `/jadwal/jam`).
- `kebutuhan_guru <= kapasitas_minggu` per guru.
- Setiap hari aktif punya `LESSON`.

---

## 5. Alur Fitur

### 5.1 `/jadwal/jam` — hari aktif + jam per hari

- Panel **Hari Aktif**: checkbox Senin–Minggu, default Senin–Jumat.
- Tab hari hanya untuk hari aktif.
- Hari aktif tanpa jam menampilkan tombol:
  - **Gunakan Contoh Jam**
  - **Salin dari hari lain**
- CRUD `LESSON`/`BREAK`/`PRAYER` per hari; validasi overlap per hari.
- Menonaktifkan hari yang punya jadwal ditolak.
- Toggle hari memakai permission `manage:jadwal`.

### 5.2 `/kurikulum` — JP mapel & pembagian guru

Route baru, permission baru `manage:kurikulum` (ADMIN, WAKA_KURIKULUM).

- Pilih tahun ajaran dan kelas.
- Tabel mapel kelas: total JP/minggu (`class_subjects`).
- Untuk tiap mapel: daftar guru + JP (`teaching_assignments`).
- Validasi: Σ JP guru = total JP mapel; guru harus terpetakan ke mapel.
- Peringatan bila total JP kelas melebihi kapasitas.

### 5.3 `/jadwal/generate` — generator

Route baru, permission `manage:jadwal`.

1. Pilih semester (default aktif).
2. Kartu readiness:
   - hari aktif & jam per hari;
   - `class_subjects` dan `teaching_assignments`;
   - mapping guru–mapel;
   - kapasitas kelas/guru.
3. Opsi: batas JP berurutan (default 2).
4. **Buat Pratinjau** → membuat `schedule_runs` `DRAFT`.
5. Tampilkan statistik, kartu draft per kelas (dikelompokkan per hari), dan daftar slot gagal beserta alasan.
6. **Commit ke Jadwal** atau **Batalkan**.
7. Riwayat run per semester.

---

## 6. Generator

### 6.1 Modul murni

`lib/schedule-generator/engine.ts` + `types.ts` (tanpa akses DB agar mudah diuji).

Input:

- daftar kelas,
- `class_subjects`,
- `teaching_assignments`,
- peta hari → nomor periode `LESSON` tersedia,
- jadwal existing sebagai slot terpakai.

Demand per assignment = `weekly_periods − JP existing yang sudah terjadwal`.

### 6.2 Algoritma

- Greedy + penalty + beberapa randomized restart (mis. 20–30 percobaan), ambil hasil terbaik.
- Feasible: kelas bebas, guru bebas, periode ada di hari tersebut.
- Penalti:
  - mapel sama menumpuk di hari yang sama;
  - JP berurutan melebihi batas;
  - guru berlubang (preferensi kontigu).
- Place per JP, lalu gabungkan blok bersebelahan dengan (kelas, mapel, guru) sama menjadi `period_start..period_end`.
- Output: `{ schedules[], unscheduled[], stats }`.

### 6.3 Commit

`data-access/schedule-generation.ts`, transaksi `getDbPool()`:

1. Muat run `FOR UPDATE`, pastikan masih `DRAFT`.
2. Muat ulang jadwal dan konfigurasi.
3. Validasi tiap baris draft (hari aktif, periode hari itu, bentrok guru/kelas, mapping).
4. Insert baris yang aman; lewati konflik dan catat.
5. Update run `COMMITTED`, `committed_at`, `summary`.
6. Tulis audit `schedule.run.commit`.

Cancel hanya mengubah status ke `CANCELLED` + audit.

---

## 7. Perubahan Kode

### 7.1 Skema & migrasi

- `db/schema/enums.ts` — `schedule_run_status`, `calendar_event_kind`.
- `db/schema/academic.ts` — `class_subjects`, `teaching_assignments` (atau `curriculum.ts` baru).
- `db/schema/scheduling.ts` — `semester_days`, `time_slots.day_of_week`, `schedule_runs`, `semester_calendar_events`.
- `db/schema/index.ts` — export modul baru.
- `drizzle/0002_*.sql` — hasil `npm run db:generate` + backfill manual.

### 7.2 Data access baru

- `data-access/semester-days.ts`
- `data-access/curriculum.ts`
- `data-access/schedule-generation.ts`
- `data-access/calendar.ts` (untuk hari libur, lihat §9)

### 7.3 Data access yang diubah

- `data-access/time-slots.ts` — validasi & query per hari; seed per hari aktif; salin antar hari.
- `data-access/schedules.ts` — validasi hari aktif + periode per hari; copy menyertakan `semester_days`.
- `data-access/master.ts` — `createSemester` membuat 7 baris `semester_days`.
- `data-access/journals.ts` / dashboard — integrasi hari libur (lihat §9).

### 7.4 Validator

- `lib/validators/schedule.ts` — `dayOfWeek` pada time slot; validasi hari aktif tetap di data access.
- `lib/validators/curriculum.ts` — class subject & teaching assignment.
- `lib/validators/schedule-generation.ts` — opsi generate & commit/cancel.
- `lib/validators/calendar.ts` — event hari libur.

### 7.5 UI & route

- `app/(app)/jadwal/jam/page.tsx` + `actions.ts` — hari aktif & jam per hari.
- `app/(app)/kurikulum/page.tsx` + `actions.ts` — JP mapel & pembagian guru.
- `app/(app)/jadwal/generate/page.tsx` + `actions.ts` — readiness, pratinjau, commit/cancel, riwayat.
- `app/(app)/kalender-akademik/page.tsx` + `actions.ts` — kalender libur (§9).
- `app/(app)/jadwal/page.tsx` — dropdown hari aktif, kirim `dayOfWeek` ke kalender, tombol generator.
- `components/domain/teaching-calendar.tsx` — rewrite `CalendarGrid` menjadi grid baris per hari.
- `components/domain/app-shell.tsx` — menu Kurikulum Kelas, Generate Jadwal, Kalender Akademik.
- `lib/permissions.ts` — tambah `manage:kurikulum` dan `manage:kalender_akademik` (ADMIN + WAKA_KURIKULUM).

### 7.6 Seed

- `db/seed-data/jadwal-2026-2027.ts` — `SeedTimeSlot` mendapat `dayOfWeek`.
- `db/seed.ts`:
  - buat `semester_days` (1–7, aktif 1–5);
  - replikasi susunan jam untuk hari 1–5;
  - turunkan `class_subjects` dan `teaching_assignments` dari 109 blok jadwal seed.

---

## 8. Migration & Backfill

`npm run db:generate` lalu tambahkan langkah backfill pada migration:

1. Tambah `semester_days` dan isi 7 baris per semester (1–5 aktif).
2. Tambah `time_slots.day_of_week` (nullable sementara).
3. Duplikasi slot lama ke hari 2–5.
4. Set slot lama `day_of_week = 1`.
5. `ALTER COLUMN day_of_week SET NOT NULL`.
6. Drop unique index lama; buat unique index baru; tambah CHECK 1–7.
7. Buat tabel `class_subjects`, `teaching_assignments`, `schedule_runs`, `semester_calendar_events` dan enum terkait.

Data seed memakai hari 1–5 sehingga backfill aman.

---

## 9. Penanda Hari Libur (Rekomendasi)

### 9.1 Masalah

- Rekap absensi menghitung sesi dari `journals` (`data-access/journals.ts:914`), jadi hari tanpa jurnal otomatis tidak masuk rekap.
- Monitoring/coverage harian menghitung semua jadwal pada tanggal itu dengan `LEFT JOIN journals` (`data-access/schedules.ts:964`). Pada tanggal libur, semua slot tampak **"belum diisi"** dan coverage turun, karena sistem belum tahu itu libur.

### 9.2 Model: `semester_calendar_events`

```text
semester_calendar_events (
  id uuid PK,
  semester_id uuid FK semesters ON DELETE CASCADE,
  start_date date NOT NULL,
  end_date date NOT NULL,
  name varchar(120) NOT NULL,
  kind enum calendar_event_kind NOT NULL DEFAULT 'HOLIDAY',
  affects_journal boolean NOT NULL DEFAULT true,
  note text,
  created_by uuid FK users,
  created_at, updated_at
)
```

- Enum `calendar_event_kind`: `HOLIDAY`, `EXAM`, `EVENT`, `OTHER`.
- CHECK `end_date >= start_date`. **Libur sehari** memakai `start_date = end_date`, jadi satu mekanisme untuk 1 hari maupun rentang panjang.
- Index `(semester_id, start_date, end_date)`.
- `start_date` dan `end_date` wajib berada di dalam rentang semester.
- Overlap antar rentang dalam satu semester ditolak di server agar lookup deterministik.
- Input retroaktif (tanggal lampau) diizinkan.

Alasan:

- Mendukung libur panjang (libur semester, puasa, jeda) tanpa banyak baris.
- `affects_journal` memisahkan event yang mengecualikan monitoring (libur/ujian) dari event yang tidak.
- Bisa dipakai untuk menghitung hari efektif dan laporan nanti.

### 9.3 Aturan final (disepakati)

| Aspek | Keputusan |
|---|---|
| Pengelola | ADMIN + WAKA_KURIKULUM via permission `manage:kalender_akademik`; GURU hanya melihat banner |
| Libur sehari | `start_date = end_date` |
| Validasi tanggal | `start_date` dan `end_date` wajib di dalam rentang semester |
| Rentang overlap | Ditolak server |
| Input retroaktif | Diizinkan (tidak dibatasi tanggal "hari ini") |
| Jurnal existing pada rentang | Diizinkan dengan peringatan jumlah jurnal; jurnal tidak dihapus otomatis |
| Rekap absensi | Tidak berubah; jurnal existing tetap dihitung |
| `saveJournal` | Tidak diblokir; jurnal di hari libur dianggap kelas pengganti |
| Coverage historis | Tidak disimpan sebagai snapshot; penandaan retroaktif hanya memengaruhi tampilan saat ini |

### 9.4 Perilaku input retroaktif (admin lupa)

1. Admin/Waka membuka monitoring tanggal lampau dan melihat "belum diisi".
2. Klik **Tandai tanggal ini libur**; event dibuat dengan `start_date = end_date` tanggal tersebut.
3. Karena monitoring dihitung saat halaman dibuka (bukan disimpan), tampilan tanggal itu berubah menjadi state libur saat dibuka ulang.
4. Jika sudah ada jurnal pada tanggal tersebut, modal menampilkan peringatan "N jurnal pada rentang ini; jurnal tetap tersimpan". Jurnal tidak dihapus otomatis dan tetap dihitung pada rekap.
5. Admin dapat menghapus jurnal yang keliru secara manual bila perlu (aksi terpisah dengan audit).

### 9.5 Integrasi

| Titik | Perubahan |
|---|---|
| `data-access/calendar.ts` | `getCalendarEventForDate(semesterId, date)` dengan `start_date <= date AND end_date >= date` dan `affects_journal = true`; CRUD event + hitung jurnal existing pada rentang. |
| Dashboard | Jika hari ini event yang mengecualikan jurnal: tampilkan banner **"Hari libur: <nama>"**, jangan hitung coverage dan jangan tampilkan daftar "belum diisi". |
| `/jurnal` monitoring | Jika tanggal monitoring adalah event: tampilkan state libur, coverage `N/A`, sembunyikan daftar "belum diisi". |
| `saveJournal` | Tidak diblokir; jurnal pada hari libur dianggap kelas pengganti dan tetap tersimpan. |
| Rekap absensi | Tidak berubah (berbasis jurnal). Jurnal existing pada hari libur tetap dihitung. |
| Generator | Tidak terpengaruh (berbasis pola mingguan). Kalender libur hanya untuk pemantauan/laporan. |
| `/jadwal/jam` | Tidak berubah. |

### 9.6 UI

1. Halaman **`/kalender-akademik`** (ADMIN/WAKA): daftar event per semester, filter bulan, modal tambah/ubah/hapus (rentang tanggal, nama, jenis, mengecualikan jurnal). Form default `end_date = start_date`, dengan validasi `end >= start`.
2. Aksi cepat **"Tandai tanggal ini libur"** di card monitoring `/jurnal` dan dashboard Waka:
   - prefill `start_date = end_date = tanggal monitoring`;
   - `kind = HOLIDAY`, `affects_journal = true`;
   - peringatan jumlah jurnal existing sebelum simpan;
   - setelah simpan, monitoring langsung menampilkan state libur.
3. Badge pada tanggal libur di kalender akademik.

### 9.7 Alternatif yang dipertimbangkan

| Alternatif | Kelebihan | Kekurangan |
|---|---|---|
| Tabel `holidays` satu baris per tanggal | Sangat sederhana | Libur panjang butuh banyak baris; sulit dikelola |
| Tambah `is_holiday` pada `semester_days` | Tanpa tabel baru | Salah konsep: hari libur berbasis tanggal, bukan pola mingguan |
| Deteksi dari tidak adanya jurnal | Tanpa konfigurasi | Tidak bisa membedakan libur vs guru lupa isi |
| Sinkronisasi kalender eksternal | Otomatis | Di luar cakupan, butuh integrasi pihak ketiga |

**Rekomendasi akhir:** `semester_calendar_events` berbasis rentang + aksi cepat "Tandai libur" dari monitoring, dengan aturan final pada §9.3.

---

## 10. Dokumentasi yang Wajib Diperbarui

- `docs/database-concept.md` — ubah §4.18 `time_slots`; tambah `semester_days`, `class_subjects`, `teaching_assignments`, `schedule_runs`, `semester_calendar_events`; enum; ERD; checklist integritas.
- `docs/prd.md` — FR susunan jam per hari, FR generator, FR kalender libur, permission matrix, glosarium.
- `docs/ui-ux-concept.md` — kalender grid baris, `/jadwal/jam` per hari, `/kurikulum`, `/jadwal/generate`, `/kalender-akademik`, state libur pada monitoring.
- `docs/architecture.md` — data-access baru, modul generator, route, permission baru.
- `docs/implementation-status.md` — status milestone, file map, gap yang ditutup/ditambah.

---

## 11. Tahapan Implementasi

1. **Fase 0 — Hari aktif & jam per hari**
   - `semester_days`, migration/backfill, `createSemester`, seed.
   - `/jadwal/jam` per hari + toggle hari aktif.
   - Validasi jadwal & copy per hari.
   - Rewrite kalender ke grid baris.
2. **Fase 1 — Kurikulum**
   - `class_subjects` + `teaching_assignments`.
   - `data-access/curriculum.ts`, validator, halaman `/kurikulum`, permission `manage:kurikulum`.
3. **Fase 2 — Generator**
   - Engine murni, `schedule_runs`, `data-access/schedule-generation.ts`.
   - `/jadwal/generate` + tombol di `/jadwal`.
4. **Fase 3 — Kalender libur**
   - `semester_calendar_events` + `calendar_event_kind`, permission `manage:kalender_akademik` (ADMIN + WAKA).
   - CRUD `/kalender-akademik`, aksi cepat "Tandai libur" di dashboard Waka dan monitoring `/jurnal`.
   - Validasi: rentang di dalam semester, tidak overlap, peringatan jurnal existing.
   - Integrasi state libur pada dashboard dan monitoring.
5. **Fase 4 — Dokumentasi & verifikasi**
   - Update 5 dokumen source of truth.
   - Jalankan `npm run db:generate`, `db:migrate`, `db:seed`, `typecheck`, `lint`, `build`.
   - Uji manual: seed → atur hari aktif → atur kurikulum → generate → commit → cek jadwal.
   - Uji hari libur: tandai tanggal → monitoring tidak menghitung "belum diisi".

---

## 12. Verifikasi

```bash
npm run db:generate
npm run db:migrate
npm run db:seed
npm run typecheck
npm run lint
npm run build
```

Uji manual minimal:

1. Aktifkan Sabtu di `/jadwal/jam`, tambah jam Sabtu, pastikan kalender menampilkan Sabtu.
2. Buat jadwal manual di hari dengan periode yang tidak ada → harus ditolak.
3. Atur `class_subjects` MTK 8 dan assignment Guru A 4 + Guru B 4; total tidak cocok → ditolak.
4. Generate pratinjau tanpa bentrok; commit; cek `/jadwal`.
5. Generate dengan kapasitas kurang → slot gagal dilaporkan, bukan bentrok.
6. Tandai tanggal libur → coverage monitoring menampilkan state libur, bukan "belum diisi".

---

## 13. Batasan dan Pertanyaan Terbuka

### 13.1 Batasan tahap ini

- JP disimpan per kelas per tahun ajaran, bukan per semester.
- Generator mengisi di sekitar jadwal existing; menimpa jadwal lama (yang belum berjurnal) belum termasuk (P1).
- Belum ada ketersediaan guru, preferensi jam, ruang, atau double-period.
- Algoritma heuristik: hasil baik, bukan optimal; sisa gagal dilaporkan.
- Kalender libur berbasis tanggal masuk Fase 3. Input retroaktif tidak menghapus jurnal dan tidak mengubah rekap; coverage historis tidak disimpan sebagai snapshot.
- Satu susunan jam per hari; variasi jam per hari sudah didukung, tetapi belum ada pola per pekan (mis. pekan ujian).

### 13.2 Pertanyaan yang perlu diputuskan sekolah

1. Apakah Sabtu atau Minggu dipakai? Default Senin–Jumat.
2. Apakah JP mapel berbeda antar jurusan/tingkat? Model sudah mendukung per kelas.
3. Apakah satu mapel boleh dipecah lebih dari 2 guru? Model mendukung jumlah guru berapa pun selama total JP cocok.
4. Apakah JP berurutan maksimal 2 atau 3 untuk mapel tertentu?
5. Sudah diputuskan: libur/ujian mengecualikan monitoring secara default (`affects_journal = true`). Event lain dapat dibuat dengan `affects_journal = false`.
6. Apakah perlu jam khusus Jumat (mis. lebih pendek) — sudah didukung lewat jam per hari.

---

## 14. File Map Ringkas

### Baru

- `db/schema/curriculum.ts`
- `data-access/semester-days.ts`
- `data-access/curriculum.ts`
- `data-access/schedule-generation.ts`
- `data-access/calendar.ts` (Fase 3)
- `lib/schedule-generator/engine.ts`
- `lib/schedule-generator/types.ts`
- `lib/validators/curriculum.ts`
- `lib/validators/schedule-generation.ts`
- `lib/validators/calendar.ts` (Fase 3)
- `app/(app)/kurikulum/page.tsx`, `actions.ts`
- `app/(app)/jadwal/generate/page.tsx`, `actions.ts`
- `app/(app)/kalender-akademik/page.tsx`, `actions.ts` (Fase 3)
- `drizzle/0002_*.sql` + meta

### Diubah

- `db/schema/enums.ts`
- `db/schema/scheduling.ts`
- `db/schema/academic.ts` atau `db/schema/index.ts`
- `db/seed.ts`
- `db/seed-data/jadwal-2026-2027.ts`
- `data-access/time-slots.ts`
- `data-access/schedules.ts`
- `data-access/master.ts`
- `lib/permissions.ts`
- `lib/validators/schedule.ts`
- `components/domain/teaching-calendar.tsx`
- `components/domain/app-shell.tsx`
- `app/(app)/jadwal/page.tsx`
- `app/(app)/jadwal/jam/page.tsx`, `actions.ts`
- Dashboard & monitoring untuk state libur (Fase 3)
