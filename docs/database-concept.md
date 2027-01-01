# Database Concept — SiJAR

| Field | Value |
|---|---|
| DBMS | PostgreSQL 16 (Neon) |
| ORM | Drizzle ORM |
| Driver | `@neondatabase/serverless` — HTTP untuk query, Pool/WebSocket untuk transaksi |
| Naming | `snake_case` untuk tabel/kolom; `camelCase` untuk property TypeScript |
| Primary key | UUID `gen_random_uuid()` |
| Audit kolom | `created_at`, `updated_at`, `deleted_at` pada entitas master/operasional |
| Soft delete | `deleted_at IS NULL` berarti aktif |

Implementasi aktual: `db/schema/*.ts`, koneksi: `lib/db.ts`, migration: `drizzle/`.

---

## 1. Prinsip Desain

1. **Histori tidak boleh hilang.** Kelas siswa dan jadwal lintas tahun dimodelkan sebagai baris baru, bukan update kolom.
2. **Absensi adalah exception.** Hanya ketidakhadiran disimpan. Kehadiran = total siswa aktif di kelas − jumlah baris absensi.
3. **Jadwal adalah jangkar.** Jurnal terikat ke `schedule_id` + `date`; absensi terikat ke `journal_id`.
4. **Foreign key wajib, cascade terkendali.**
   - `ON DELETE RESTRICT` untuk master data historis.
   - `ON DELETE CASCADE` hanya untuk anak murni: `attendance_records` → `journals`, `user_roles` → `users`.
5. **Index untuk query umum:** `(schedule_id, date)`, `(student_id, academic_year_id)`, `(teacher_id, semester_id, day_of_week)`, `(class_id, academic_year_id)`.
6. **Transaksi atomik** untuk jurnal + absensi dan promosi massal.
7. **Snapshot guru** pada jurnal: `journals.teacher_id` disalin dari jadwal saat jurnal dibuat.
8. **Status aktif tunggal** dijaga partial unique index.
9. **Bentrok jadwal** divalidasi di server (overlap interval), karena unique index pada `period_start` saja tidak cukup.
10. **Daftar besar** memakai query server-side: filter/pencarian di SQL, sorting dari whitelist kolom, `limit`/`offset`, dan query `count` terpisah untuk metadata pagination. Tidak menarik seluruh tabel ke aplikasi.

---

## 2. ERD Ringkas

```text
users ──< user_roles
users ─── teacher_profiles (1:1)

academic_years ──< semesters ──< schedules
semesters ──< semester_days
semesters ──< time_slots (per hari)
semesters ──< semester_calendar_events
semesters ──< schedule_runs
academic_years ──< classes
departments ──< classes
subjects ──< schedules
classes ──< class_subjects >── subjects
class_subjects ──< teaching_assignments >── users(teacher)
users(teacher) ──< schedules
users(teacher) ──< teacher_subjects >── subjects

students ──< student_enrollments >── classes
                                >── academic_years
                                >── promotion_batches

classes ──< class_promotion_rules >── classes (to_class)
promotion_batches ── (from_year, to_year)

schedules ──< journals ──< attendance_records >── students

assessment_categories ──< assessments >── classes
                              │           >── subjects
                              │           >── semesters
                              │           >── users(teacher)
                              └──< grade_entries >── students

grading_schemes >── semesters, subjects
final_grades >── students, semesters, subjects, classes, grading_schemes
audit_logs >── users(actor)
```

---

## 3. Enum

| Enum | Nilai |
|---|---|
| `role` | `ADMIN`, `GURU`, `WAKA_KURIKULUM` |
| `semester_name` | `GANJIL`, `GENAP` |
| `time_slot_kind` | `LESSON`, `BREAK`, `PRAYER` |
| `attendance_status` | `SAKIT`, `IZIN`, `ALPA`, `DISPENSASI` |
| `enrollment_status` | `ACTIVE`, `COMPLETED`, `GRADUATED`, `TRANSFERRED`, `DROPPED_OUT` |
| `promotion_action` | `PROMOTE`, `RETAIN`, `GRADUATE`, `TRANSFERRED`, `DROPPED_OUT` |
| `promotion_batch_status` | `DRAFT`, `COMMITTED`, `CANCELLED` |
| `schedule_run_status` | `DRAFT`, `COMMITTED`, `CANCELLED` |
| `calendar_event_kind` | `HOLIDAY`, `EXAM`, `EVENT`, `OTHER` |
| `assessment_mode` | `FORMATIF`, `SUMATIF` |
| `assessment_status` | `DRAFT`, `SUBMITTED`, `LOCKED` |
| `final_grade_status` | `DRAFT`, `FINAL`, `LOCKED` |
| `attendance_policy` | `ALPA_ONLY`, `ALL_ABSENCES` |

> `HADIR` bukan nilai enum karena kehadiran tidak disimpan. UI menampilkan `HADIR` untuk siswa tanpa baris absensi.
> Nama kategori asesmen (Tugas, Ulangan Harian, ASTS, ASAT, dll) tidak memakai enum; disimpan di tabel `assessment_categories` agar dapat dikonfigurasi sekolah. Setiap kategori wajib memiliki mode `FORMATIF` atau `SUMATIF`.

---

## 4. Definisi Tabel

### 4.1 `users`

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK, default random |
| `email` | varchar(255) | UNIQUE, NOT NULL |
| `password_hash` | text | NOT NULL |
| `name` | varchar(255) | NOT NULL |
| `is_active` | boolean | NOT NULL DEFAULT true |
| `created_at` | timestamptz | NOT NULL DEFAULT now() |
| `updated_at` | timestamptz | NOT NULL DEFAULT now() |
| `deleted_at` | timestamptz | NULL |

Index: `users_email_unique`, `users_deleted_at_idx`.

### 4.2 `user_roles`

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `user_id` | uuid | FK `users(id)` ON DELETE CASCADE |
| `role` | enum `role` | NOT NULL |

UNIQUE `(user_id, role)`.

### 4.3 `teacher_profiles`

| Kolom | Tipe | Constraint |
|---|---|---|
| `user_id` | uuid | PK, FK `users(id)` ON DELETE CASCADE |
| `nip` | varchar(30) | UNIQUE, NULL |
| `expertise_note` | text | NULL |
| `created_at` | timestamptz | NOT NULL DEFAULT now() |
| `updated_at` | timestamptz | NOT NULL DEFAULT now() |

### 4.4 `academic_years`

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `name` | varchar(20) | UNIQUE, NOT NULL — contoh `2026/2027` |
| `start_date` | date | NOT NULL |
| `end_date` | date | NOT NULL |
| `is_active` | boolean | NOT NULL DEFAULT false |
| `created_at`, `updated_at` | timestamptz | NOT NULL DEFAULT now() |
| `deleted_at` | timestamptz | NULL |

Partial unique index: `academic_years_single_active` pada `(is_active) WHERE is_active = true`.

### 4.5 `semesters`

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `academic_year_id` | uuid | FK `academic_years(id)` |
| `name` | enum `semester_name` | NOT NULL |
| `start_date` | date | NOT NULL |
| `end_date` | date | NOT NULL |
| `is_active` | boolean | NOT NULL DEFAULT false |
| `created_at`, `updated_at` | timestamptz | NOT NULL DEFAULT now() |
| `deleted_at` | timestamptz | NULL |

UNIQUE `(academic_year_id, name)`.
Partial unique index: `semesters_single_active` pada `(is_active) WHERE is_active = true`.
Aturan aplikasi: semester aktif harus berada pada tahun ajaran aktif.

### 4.6 `departments`

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `code` | varchar(20) | UNIQUE, NOT NULL |
| `name` | varchar(100) | NOT NULL |
| `is_active` | boolean | NOT NULL DEFAULT true |
| `created_at`, `updated_at`, `deleted_at` | timestamptz | |

### 4.7 `classes`

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `academic_year_id` | uuid | FK `academic_years(id)` |
| `department_id` | uuid | FK `departments(id)` |
| `grade_level` | integer | NOT NULL, CHECK 7–12 |
| `section` | varchar(10) | NOT NULL |
| `homeroom_teacher_id` | uuid | FK `users(id)`, NULL |
| `is_active` | boolean | NOT NULL DEFAULT true |
| `created_at`, `updated_at`, `deleted_at` | timestamptz | |

UNIQUE `(academic_year_id, department_id, grade_level, section)`.
Index: `(academic_year_id)`, `(department_id)`.
`section` boleh berupa string kosong jika sekolah tidak memakai rombel; label kelas menjadi `<grade_level> <department.code>`.

### 4.8 `subjects`

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `code` | varchar(20) | UNIQUE, NOT NULL |
| `name` | varchar(100) | NOT NULL |
| `is_active` | boolean | NOT NULL DEFAULT true |
| `created_at`, `updated_at`, `deleted_at` | timestamptz | |

### 4.9 `teacher_subjects`

| Kolom | Tipe | Constraint |
|---|---|---|
| `teacher_id` | uuid | FK `users(id)` ON DELETE CASCADE |
| `subject_id` | uuid | FK `subjects(id)` ON DELETE CASCADE |

PK komposit `(teacher_id, subject_id)`.
Dipakai untuk mapping guru–mapel dan validasi pilihan mapel pada jadwal.

### 4.10 `students`

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `nisn` | varchar(20) | UNIQUE, NOT NULL |
| `name` | varchar(255) | NOT NULL |
| `gender` | enum `gender` (`L`, `P`) | NOT NULL |
| `birth_date` | date | NULL |
| `is_active` | boolean | NOT NULL DEFAULT true |
| `created_at`, `updated_at`, `deleted_at` | timestamptz | |

**Penting:** tidak ada `class_id` di `students`. Kelas diambil dari enrollment.

### 4.11 `student_enrollments`

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `student_id` | uuid | FK `students(id)` |
| `class_id` | uuid | FK `classes(id)` |
| `academic_year_id` | uuid | FK `academic_years(id)` |
| `status` | enum `enrollment_status` | NOT NULL DEFAULT `ACTIVE` |
| `promotion_batch_id` | uuid | FK `promotion_batches(id)`, NULL |
| `created_at`, `updated_at` | timestamptz | NOT NULL DEFAULT now() |
| `deleted_at` | timestamptz | NULL |

UNIQUE `(student_id, academic_year_id)` — satu siswa hanya satu kelas per tahun.
Index: `(class_id)`, `(academic_year_id)`, `(student_id)`.
Aturan: `class.academic_year_id` harus sama dengan `academic_year_id` (divalidasi server).

### 4.12 `class_promotion_rules`

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `from_class_id` | uuid | FK `classes(id)` |
| `to_class_id` | uuid | FK `classes(id)`, NULL untuk lulus |
| `academic_year_from_id` | uuid | FK `academic_years(id)` |
| `academic_year_to_id` | uuid | FK `academic_years(id)` |
| `action` | enum `promotion_action` | NOT NULL |
| `created_at`, `updated_at` | timestamptz | |

UNIQUE `(from_class_id, academic_year_to_id)`.

### 4.13 `promotion_batches`

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `from_academic_year_id` | uuid | FK `academic_years(id)` |
| `to_academic_year_id` | uuid | FK `academic_years(id)` |
| `status` | enum `promotion_batch_status` | NOT NULL DEFAULT `DRAFT` |
| `created_by` | uuid | FK `users(id)` |
| `committed_at` | timestamptz | NULL |
| `cancelled_at` | timestamptz | NULL |
| `summary` | jsonb | ringkasan `{promote, retain, graduate, transferred, droppedOut}` |
| `created_at`, `updated_at` | timestamptz | |

Index: `(from_academic_year_id, to_academic_year_id)`.

### 4.14 `schedules`

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `semester_id` | uuid | FK `semesters(id)` |
| `teacher_id` | uuid | FK `users(id)` |
| `subject_id` | uuid | FK `subjects(id)` |
| `class_id` | uuid | FK `classes(id)` |
| `day_of_week` | smallint | NOT NULL, CHECK 1–7 (1=Senin) |
| `period_start` | smallint | NOT NULL |
| `period_end` | smallint | NOT NULL |
| `room` | varchar(50) | NULL |
| `is_active` | boolean | NOT NULL DEFAULT true |
| `created_at`, `updated_at` | timestamptz | NOT NULL DEFAULT now() |
| `deleted_at` | timestamptz | NULL |

Constraint:
- CHECK `period_end >= period_start`.
- UNIQUE `(semester_id, teacher_id, day_of_week, period_start)`.
- UNIQUE `(semester_id, class_id, day_of_week, period_start)`.
- Index `(teacher_id, semester_id, day_of_week)`, `(class_id, semester_id, day_of_week)`.

Validasi overlap (server):
```text
existing.period_start <= new.period_end AND existing.period_end >= new.period_start
```
dilakukan untuk guru dan kelas pada semester + hari yang sama, mengecualikan `id` yang sedang diedit dan baris soft-deleted.

Jika semester sudah memiliki `time_slots` bertipe `LESSON`, `period_start` dan `period_end` wajib merujuk nomor jam yang tersedia. Validasi ini menjaga kalender tetap dapat memetakan jadwal ke jam sebenarnya.

### 4.15 `journals`

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `schedule_id` | uuid | FK `schedules(id)` |
| `date` | date | NOT NULL |
| `teacher_id` | uuid | FK `users(id)` — snapshot |
| `material` | text | NOT NULL |
| `activity` | text | NOT NULL |
| `notes` | text | NULL |
| `created_by` | uuid | FK `users(id)` |
| `created_at`, `updated_at` | timestamptz | NOT NULL DEFAULT now() |

UNIQUE `(schedule_id, date)` — satu jurnal per pertemuan.
Index: `date`, `(schedule_id, date)`, `teacher_id`.

### 4.16 `attendance_records`

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `journal_id` | uuid | FK `journals(id)` ON DELETE CASCADE |
| `student_id` | uuid | FK `students(id)` |
| `status` | enum `attendance_status` | NOT NULL, hanya 4 nilai tidak hadir |
| `note` | varchar(255) | NULL |

UNIQUE `(journal_id, student_id)`.
Index: `(journal_id)`, `(student_id)`.

### 4.17 `audit_logs`

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `actor_id` | uuid | FK `users(id)` |
| `action` | varchar(50) | NOT NULL — `schedule.create`, `promotion.commit`, dll |
| `entity_type` | varchar(50) | NOT NULL |
| `entity_id` | uuid | NULL |
| `payload` | jsonb | NULL |
| `created_at` | timestamptz | NOT NULL DEFAULT now() |

Index: `(created_at)`, `(entity_type, entity_id)`.

### 4.18 `time_slots` — susunan jam per hari

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `semester_id` | uuid | FK `semesters(id)` |
| `day_of_week` | smallint | NOT NULL, CHECK 1–7 |
| `label` | varchar(64) | NOT NULL — mis. `Jam 1`, `Istirahat`, `Sholat Dzuhur` |
| `kind` | enum `time_slot_kind` | NOT NULL DEFAULT `LESSON` |
| `period_number` | smallint | NULL; wajib 1–20 untuk `LESSON`, NULL untuk `BREAK`/`PRAYER` |
| `start_time` | time | NOT NULL |
| `end_time` | time | NOT NULL |
| `created_at`, `updated_at` | timestamptz | NOT NULL DEFAULT now() |

Constraint:
- CHECK `end_time > start_time`.
- CHECK `day_of_week BETWEEN 1 AND 7`.
- CHECK `(kind = 'LESSON' AND period_number BETWEEN 1 AND 20) OR (kind <> 'LESSON' AND period_number IS NULL)`.
- UNIQUE parsial `(semester_id, day_of_week, period_number) WHERE period_number IS NOT NULL`.
- Index `(semester_id, day_of_week, start_time)`.

Aturan aplikasi:
- Susunan jam disimpan per hari; setiap hari aktif dapat memiliki jam, istirahat, dan sholat sendiri.
- Rentang waktu antar entri tidak boleh overlap pada hari yang sama; divalidasi server.
- `schedules.period_start`/`period_end` merujuk `period_number` pada `day_of_week` jadwal tersebut.
- Istirahat dan sholat tidak membuat baris `schedules`; hanya ditampilkan dari `time_slots`.
- Nomor jam yang sudah dipakai jadwal aktif pada hari tersebut tidak dapat dihapus.

### 4.19 `semester_days` — hari aktif per semester

| Kolom | Tipe | Constraint |
|---|---|---|
| `semester_id` | uuid | FK `semesters(id)` ON DELETE CASCADE |
| `day_of_week` | smallint | CHECK 1–7 |
| `is_active` | boolean | NOT NULL DEFAULT true |
| `created_at`, `updated_at` | timestamptz | NOT NULL DEFAULT now() |

PK `(semester_id, day_of_week)`. Setiap semester memiliki 7 baris; default aktif Senin–Jumat. Menonaktifkan hari yang sudah memiliki jadwal ditolak server.

### 4.20 `class_subjects` — JP mapel per kelas

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `class_id` | uuid | FK `classes(id)` RESTRICT |
| `subject_id` | uuid | FK `subjects(id)` RESTRICT |
| `weekly_periods` | smallint | NOT NULL, CHECK 1–40 |
| `is_active` | boolean | NOT NULL DEFAULT true |
| `created_at`, `updated_at` | timestamptz | NOT NULL DEFAULT now() |

UNIQUE `(class_id, subject_id)`; index `(subject_id)`. Berlaku per kelas pada tahun ajaran dan dipakai kedua semester. JP mingguan dibagi ke guru melalui `teaching_assignments`; opsi ukuran sesi diatur global per JP guru melalui `session_patterns` (dengan override opsional per assignment).

### 4.20b `session_patterns` — opsi pola sesi global per JP guru

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `weekly_periods` | smallint | NOT NULL, CHECK 1–40 |
| `sizes` | smallint[] | NOT NULL; minimal 1 ukuran, maksimal 40 |
| `sort_order` | smallint | NOT NULL DEFAULT 0; preferensi urutan coba |
| `created_at`, `updated_at` | timestamptz | NOT NULL DEFAULT now() |

UNIQUE `(weekly_periods, sizes)`; index `(weekly_periods)`.
Invariant aplikasi: setiap elemen `sizes` 1–40, disimpan terurut menurun, dan `SUM(sizes) = weekly_periods`. Satu JP dapat memiliki beberapa opsi pola (mis. 6 JP → `4+2`, `3+3`, `2+2+2`). Generator memilih salah satu opsi yang feasible per assignment; total blok selalu sama dengan JP assignment. Jika JP tidak memiliki pola dan assignment tidak memiliki override, generator memakai fallback fleksibel (`maxConsecutive`). Migrasi awal mengisi katalog dari kombinasi unik `session_sizes` yang sudah ada lalu mengosongkan `teaching_assignments.session_sizes` agar assignment lama mengikuti mode otomatis.

### 4.21 `teaching_assignments` — pembagian JP ke guru

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `class_subject_id` | uuid | FK `class_subjects(id)` ON DELETE CASCADE |
| `teacher_id` | uuid | FK `users(id)` RESTRICT |
| `weekly_periods` | smallint | NOT NULL, CHECK 1–40 |
| `session_sizes` | smallint[] | NULL; override manual ukuran sesi milik guru |
| `created_at`, `updated_at` | timestamptz | NOT NULL DEFAULT now() |

UNIQUE `(class_subject_id, teacher_id)`; index `(teacher_id)`.
Invariant aplikasi: `SUM(teaching_assignments.weekly_periods) = class_subjects.weekly_periods`; guru wajib terpetakan di `teacher_subjects`; jika override `session_sizes` diisi, setiap elemen 1–40 dan `SUM(session_sizes) = teaching_assignments.weekly_periods`. Jika `session_sizes` NULL, assignment memakai opsi `session_patterns` untuk `weekly_periods` tersebut; jika tidak ada opsi, generator fallback fleksibel. Generator **wajib** menempatkan tiap elemen pola/override sebagai blok utuh berurutan yang tidak dipecah (mis. `{4,2}` = sesi 4 JP dan sesi 2 JP; masing-masing berurutan dalam satu hari) dan tiap sesi assignment yang sama **wajib berada di hari berbeda** (maksimal satu sesi per hari). Pola feasible hanya jika jumlah sesi ≤ jumlah hari aktif dan setiap sesi muat dalam jam berurutan pada hari berbeda; jika tidak ada opsi feasible, readiness error dan generate ditolak.

### 4.22 `schedule_runs` — draft generator

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `semester_id` | uuid | FK `semesters(id)` |
| `status` | enum `schedule_run_status` | NOT NULL DEFAULT `DRAFT` |
| `created_by` | uuid | FK `users(id)` |
| `payload` | jsonb | baris draft + slot gagal + opsi |
| `summary` | jsonb | statistik |
| `committed_at`, `cancelled_at` | timestamptz | NULL |
| `created_at`, `updated_at` | timestamptz | NOT NULL DEFAULT now() |

Index `(semester_id, status)`, `(created_at)`. Draft tidak mengubah `schedules` sampai commit. Commit memvalidasi ulang hari aktif, periode, konflik guru/kelas, dan mapping guru–mapel. Run berstatus `DRAFT`/`CANCELLED` boleh dihapus permanen (hard delete + audit `schedule.run.delete`); run `COMMITTED` dilindungi karena menjadi jejak penerapan jadwal.

### 4.22b `schedule_generation_errors` — error terakhir generate per semester

| Kolom | Tipe | Constraint |
|---|---|---|
| `semester_id` | uuid | PK, FK `semesters(id)` ON DELETE CASCADE |
| `message` | text | NOT NULL |
| `options` | jsonb | opsi generate terakhir (batas berurutan, restarts, time limit) |
| `created_by` | uuid | FK `users(id)` |
| `created_at`, `updated_at` | timestamptz | NOT NULL DEFAULT now() |

Satu baris per semester (upsert saat generate gagal) agar pesan error terakhir tetap terlihat di `/jadwal/generate` meski toast sudah hilang. Baris dihapus otomatis saat generate berikutnya berhasil membuat draft; kegagalan juga dicatat di audit `schedule.run.failed`.

### 4.23 `semester_calendar_events` — kalender libur/kegiatan

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `semester_id` | uuid | FK `semesters(id)` ON DELETE CASCADE |
| `start_date` | date | NOT NULL |
| `end_date` | date | NOT NULL |
| `name` | varchar(120) | NOT NULL |
| `kind` | enum `calendar_event_kind` | NOT NULL DEFAULT `HOLIDAY` |
| `affects_journal` | boolean | NOT NULL DEFAULT true |
| `note` | text | NULL |
| `created_by` | uuid | FK `users(id)` |
| `created_at`, `updated_at` | timestamptz | NOT NULL DEFAULT now() |

CHECK `end_date >= start_date`. Index `(semester_id, start_date, end_date)`.
Rentang wajib berada di dalam semester dan tidak boleh overlap dengan event lain pada semester yang sama. `affects_journal = true` mengecualikan monitoring/coverage pada tanggal tersebut; jurnal existing tidak dihapus dan tetap dihitung di rekap absensi.

### 4.24 `assessment_categories` — kategori asesmen

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `name` | varchar(80) | NOT NULL |
| `default_mode` | enum `assessment_mode` | NOT NULL |
| `sort_order` | smallint | NOT NULL DEFAULT 0 |
| `is_active` | boolean | NOT NULL DEFAULT true |
| `created_at`, `updated_at` | timestamptz | NOT NULL DEFAULT now() |
| `deleted_at` | timestamptz | NULL |

UNIQUE `(name, default_mode)` WHERE `deleted_at IS NULL`. Nama yang sama boleh dipakai sekali untuk formatif dan sekali untuk sumatif.

Seed default (11 baris): Tugas (F), Kuis (F), Praktik (F/S), Proyek (F/S), Ulangan Harian (S), ASTS (S), ASAT (S), Lainnya (F/S). Kategori yang sudah dipakai asesmen tidak dihapus keras; hanya dinonaktifkan. Asesmen wajib memakai kategori dengan mode yang sama. Mode kategori tidak boleh diubah jika sudah dipakai asesmen.

### 4.25 `grading_schemes` — bobot penilaian per semester + mapel

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `semester_id` | uuid | FK `semesters(id)` |
| `subject_id` | uuid | FK `subjects(id)` |
| `attendance_weight` | numeric(5,2) | NOT NULL DEFAULT 0 |
| `formative_weight` | numeric(5,2) | NOT NULL DEFAULT 0 |
| `summative_weight` | numeric(5,2) | NOT NULL DEFAULT 0 |
| `attendance_policy` | enum `attendance_policy` | NOT NULL DEFAULT `ALPA_ONLY` |
| `kktp` | numeric(5,2) | NULL |
| `rounding` | smallint | NOT NULL DEFAULT 0 |
| `is_active` | boolean | NOT NULL DEFAULT true |
| `created_by` | uuid | FK `users(id)` |
| `created_at`, `updated_at` | timestamptz | NOT NULL DEFAULT now() |
| `deleted_at` | timestamptz | NULL |

CHECK setiap bobot >= 0 dan total ketiga bobot = 100. UNIQUE `(semester_id, subject_id)` WHERE `deleted_at IS NULL`. Fallback aplikasi bila belum ada skema: absensi 10%, formatif 40%, sumatif 50%, `ALPA_ONLY`, pembulatan 0.

### 4.26 `assessments` — kegiatan penilaian per kelas + mapel

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `semester_id` | uuid | FK `semesters(id)` |
| `class_id` | uuid | FK `classes(id)` |
| `subject_id` | uuid | FK `subjects(id)` |
| `teacher_id` | uuid | FK `users(id)`, guru pemilik asesmen |
| `category_id` | uuid | FK `assessment_categories(id)` |
| `mode` | enum `assessment_mode` | NOT NULL |
| `title` | varchar(150) | NOT NULL |
| `date` | date | NULL |
| `max_score` | numeric(5,2) | NOT NULL DEFAULT 100 |
| `weight` | numeric(5,2) | NULL, bobot internal |
| `status` | enum `assessment_status` | NOT NULL DEFAULT `DRAFT` |
| `created_by` | uuid | FK `users(id)` |
| `created_at`, `updated_at` | timestamptz | NOT NULL DEFAULT now() |
| `deleted_at` | timestamptz | NULL |

CHECK `max_score > 0`; `weight IS NULL OR weight >= 0`. UNIQUE `(semester_id, class_id, subject_id, title)` WHERE `deleted_at IS NULL`. Index `(semester_id, class_id, subject_id)`, `(teacher_id, semester_id)`, `(category_id)`. Tahun ajaran diturunkan dari `semester_id`, tidak disimpan ganda.

### 4.27 `grade_entries` — nilai siswa per asesmen

| Kolom | Tipe | Constraint |
|---|---|---|
| `assessment_id` | uuid | FK `assessments(id)` ON DELETE CASCADE |
| `student_id` | uuid | FK `students(id)` |
| `score` | numeric(5,2) | NULL |
| `remedial_score` | numeric(5,2) | NULL |
| `note` | varchar(255) | NULL |
| `updated_by` | uuid | FK `users(id)` |
| `updated_at` | timestamptz | NOT NULL DEFAULT now() |

PK komposit `(assessment_id, student_id)`. CHECK `score IS NULL OR score >= 0`; validasi `score <= assessments.max_score` di server. Index `(student_id)`.

### 4.28 `final_grades` — snapshot nilai rapor

| Kolom | Tipe | Constraint |
|---|---|---|
| `student_id` | uuid | FK `students(id)` |
| `semester_id` | uuid | FK `semesters(id)` |
| `subject_id` | uuid | FK `subjects(id)` |
| `class_id` | uuid | FK `classes(id)` |
| `scheme_id` | uuid | FK `grading_schemes(id)` ON DELETE SET NULL |
| `formative_score` | numeric(5,2) | NULL |
| `summative_score` | numeric(5,2) | NULL |
| `attendance_score` | numeric(5,2) | NULL |
| `final_score` | numeric(5,2) | NOT NULL |
| `weights_snapshot` | jsonb | NOT NULL |
| `status` | enum `final_grade_status` | NOT NULL DEFAULT `DRAFT` |
| `calculated_at` | timestamptz | NOT NULL DEFAULT now() |
| `locked_at` | timestamptz | NULL |
| `locked_by` | uuid | FK `users(id)`, NULL |
| `updated_at` | timestamptz | NOT NULL DEFAULT now() |

PK komposit `(student_id, semester_id, subject_id)`. Index `(semester_id, class_id, subject_id)`. CHECK setiap skor 0–100. `weights_snapshot` menyimpan bobot dan kebijakan absensi saat finalisasi agar rapor historis tidak berubah.

---

## 5. Index Wajib

Didefinisikan di schema Drizzle dan/atau migration:

```sql
CREATE INDEX idx_schedules_teacher_sem_day ON schedules(teacher_id, semester_id, day_of_week);
CREATE INDEX idx_schedules_class_sem_day   ON schedules(class_id, semester_id, day_of_week);
CREATE INDEX idx_journals_date             ON journals(date);
CREATE INDEX idx_journals_schedule_date    ON journals(schedule_id, date);
CREATE INDEX idx_journals_teacher          ON journals(teacher_id);
CREATE INDEX idx_attendance_journal        ON attendance_records(journal_id);
CREATE INDEX idx_attendance_student        ON attendance_records(student_id);

CREATE INDEX enrollments_class_idx          ON student_enrollments(class_id);
CREATE UNIQUE INDEX enrollments_student_year_unique ON student_enrollments(student_id, academic_year_id);

CREATE UNIQUE INDEX academic_years_single_active ON academic_years(is_active) WHERE is_active = true;
CREATE UNIQUE INDEX semesters_single_active ON semesters(is_active) WHERE is_active = true;

CREATE INDEX idx_time_slots_semester_day ON time_slots(semester_id, day_of_week, start_time);
CREATE UNIQUE INDEX uq_time_slot_semester_day_period ON time_slots(semester_id, day_of_week, period_number) WHERE period_number IS NOT NULL;
CREATE UNIQUE INDEX uq_class_subject ON class_subjects(class_id, subject_id);
CREATE INDEX idx_teaching_assignments_teacher ON teaching_assignments(teacher_id);
CREATE INDEX idx_schedule_runs_semester_status ON schedule_runs(semester_id, status);
CREATE INDEX idx_calendar_events_semester_range ON semester_calendar_events(semester_id, start_date, end_date);

CREATE UNIQUE INDEX assessment_categories_name_mode_unique ON assessment_categories(name, default_mode) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX grading_schemes_semester_subject_unique ON grading_schemes(semester_id, subject_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX assessments_scope_title_unique ON assessments(semester_id, class_id, subject_id, title) WHERE deleted_at IS NULL;
CREATE INDEX assessments_scope_idx ON assessments(semester_id, class_id, subject_id);
CREATE INDEX assessments_teacher_idx ON assessments(teacher_id, semester_id);
CREATE INDEX grade_entries_student_idx ON grade_entries(student_id);
CREATE INDEX final_grades_scope_idx ON final_grades(semester_id, class_id, subject_id);
```

---

## 6. Transaksi Kritis

### 6.1 Simpan jurnal + absensi

```text
BEGIN
  validasi user adalah guru pemilik jadwal (atau Admin)
  pastikan belum ada jurnal untuk (schedule_id, date), kecuali edit jurnal yang sama
  INSERT journal (teacher_id = schedule.teacher_id)
  INSERT attendance_records hanya untuk siswa berstatus != HADIR
  INSERT audit_logs (opsional, aksi edit)
COMMIT
```

Semua siswa yang dimasukkan harus terdaftar `ACTIVE` pada kelas jadwal dan tahun ajaran semester berjalan.

### 6.2 Commit promosi

```text
BEGIN
  lock/validate batch + tahun ajaran tujuan belum aktif
  INSERT promotion_batches status COMMITTED
  untuk setiap enrollment ACTIVE di tahun asal:
    - PROMOTE/RETAIN -> INSERT enrollment baru (student, to_class, to_year, ACTIVE, batch)
    - GRADUATE/TRANSFERRED/DROPPED_OUT -> UPDATE enrollment asal + status akhir
    - UPDATE enrollment asal menjadi COMPLETED (atau GRADUATED)
  INSERT audit_logs
COMMIT
```

Rollback otomatis jika salah satu insert gagal.

### 6.3 Cancel promosi

- Hanya batch `COMMITTED`.
- Tahun tujuan belum aktif.
- Hapus enrollment baru yang memiliki `promotion_batch_id` batch tersebut.
- Kembalikan enrollment asal ke `ACTIVE` dan kosongkan `promotion_batch_id`.
- Batch menjadi `CANCELLED` + `cancelled_at`.
- Catat audit.

### 6.4 Finalisasi nilai kelas-mapel

```text
BEGIN
  validasi permission finalize:nilai
  hitung nilai formatif, sumatif, absensi, dan nilai akhir dari assessment + grade_entries + journals
  tolak jika ada komponen berbobot yang belum lengkap
  UPSERT final_grades (snapshot + weights_snapshot, status FINAL)
  INSERT audit_logs (nilai.finalize)
COMMIT
```

### 6.5 Kunci / unlock nilai

- Lock: ubah semua `final_grades` scope menjadi `LOCKED`, set `locked_at`/`locked_by`; asesmen scope menjadi `LOCKED`; audit `nilai.lock`.
- Unlock: hanya Admin, alasan wajib; final grades kembali `DRAFT`, asesmen kembali `SUBMITTED`; audit `nilai.unlock`.
- Selama ada final grade `FINAL`/`LOCKED`, perubahan asesmen dan nilai siswa ditolak di data-access.

---

## 7. Pola Query Penting

### Siswa aktif di kelas (form jurnal)

```sql
SELECT s.id, s.nisn, s.name
FROM student_enrollments e
JOIN students s ON s.id = e.student_id
WHERE e.class_id = $1
  AND e.academic_year_id = $2
  AND e.status = 'ACTIVE'
  AND e.deleted_at IS NULL
  AND s.deleted_at IS NULL
ORDER BY s.name;
```

### Jadwal guru hari ini + status jurnal

```sql
SELECT sch.id, sub.name AS subject, c.grade_level, c.section,
       sch.period_start, sch.period_end, j.id AS journal_id
FROM schedules sch
JOIN subjects sub ON sub.id = sch.subject_id
JOIN classes c ON c.id = sch.class_id
LEFT JOIN journals j ON j.schedule_id = sch.id AND j.date = $today
WHERE sch.teacher_id = $teacherId
  AND sch.semester_id = $activeSemesterId
  AND sch.day_of_week = $dow
  AND sch.deleted_at IS NULL
ORDER BY sch.period_start;
```

### Coverage jurnal

```sql
SELECT COUNT(*) AS total,
       COUNT(j.id) AS filled
FROM schedules sch
LEFT JOIN journals j ON j.schedule_id = sch.id AND j.date = $date
WHERE sch.semester_id = $semesterId
  AND sch.day_of_week = $dow
  AND sch.deleted_at IS NULL;
```

### Rekap absensi per siswa

```sql
SELECT s.name, s.nisn,
       COUNT(*) FILTER (WHERE a.status = 'SAKIT') AS sakit,
       COUNT(*) FILTER (WHERE a.status = 'IZIN') AS izin,
       COUNT(*) FILTER (WHERE a.status = 'ALPA') AS alpa,
       COUNT(*) FILTER (WHERE a.status = 'DISPENSASI') AS dispensasi,
       COUNT(*) AS total
FROM attendance_records a
JOIN journals j ON j.id = a.journal_id
JOIN students s ON s.id = a.student_id
WHERE j.date BETWEEN $from AND $to
  AND ($classId IS NULL OR s.id IN (
    SELECT student_id FROM student_enrollments
    WHERE class_id = $classId AND academic_year_id = $yearId
  ))
GROUP BY s.id, s.name, s.nisn
ORDER BY s.name;
```

### Nilai siswa per kelas + mapel + semester

```sql
SELECT s.id AS student_id, s.name, s.nisn,
       a.mode, a.title, a.max_score, a.weight,
       ge.score
FROM student_enrollments e
JOIN students s ON s.id = e.student_id
JOIN classes c ON c.id = e.class_id
CROSS JOIN assessments a
LEFT JOIN grade_entries ge
  ON ge.assessment_id = a.id AND ge.student_id = s.id
WHERE e.class_id = $classId
  AND e.academic_year_id = $academicYearId
  AND e.status = 'ACTIVE'
  AND a.semester_id = $semesterId
  AND a.class_id = $classId
  AND a.subject_id = $subjectId
  AND a.deleted_at IS NULL
ORDER BY s.name, a.mode, a.date;
```

Nilai formatif/sumatif = rata-rata berbobot `(score / max_score × 100)` per mode. Nilai absensi dihitung dari `journals` + `attendance_records`; `ALPA_ONLY` hanya mengurangi alpa, `ALL_ABSENCES` mengurangi semua status tidak hadir. Finalisasi memakai transaksi dan menyimpan `weights_snapshot`.

---

## 8. Aturan Integritas (Checklist Review)

- [x] Tidak ada `class_id` di `students`.
- [x] Absensi hanya menyimpan siswa tidak hadir.
- [x] Satu jurnal per `(schedule_id, date)`.
- [x] Satu enrollment per `(student_id, academic_year_id)`.
- [x] Hanya satu `academic_years.is_active = true`.
- [x] Hanya satu `semesters.is_active = true`.
- [x] `journals.teacher_id` snapshot dari `schedules.teacher_id`.
- [x] `attendance_records` cascade jika jurnal dihapus.
- [x] Tidak ada hard delete master data yang punya riwayat.
- [x] Overlap jadwal divalidasi server (guru & kelas).
- [x] Enrollment `class.academic_year_id` = `enrollment.academic_year_id` (validasi server).
- [x] Susunan jam tidak overlap dan nomor jam pelajaran unik per hari per semester.
- [x] Istirahat/sholat tersimpan di `time_slots`, bukan sebagai jadwal mengajar.
- [x] Hari aktif wajib memiliki minimal satu slot `LESSON` sebelum generator dijalankan.
- [x] Menonaktifkan hari yang sudah memiliki jadwal ditolak server.
- [x] Jumlah JP assignment = JP `class_subject`; guru assignment terpetakan di `teacher_subjects`.
- [x] Total JP efektif per kelas (jumlah `teaching_assignments.weekly_periods`) = kapasitas minggu, yaitu jumlah slot `LESSON` pada hari aktif di `/jadwal/jam`. Kekurangan kapasitas juga error, bukan hanya kelebihan.
- [x] Draft `schedule_runs` tidak mengubah `schedules` sebelum commit.
- [x] Rentang event kalender berada di dalam semester, tidak overlap, dan libur tidak menghapus jurnal.
- [x] Formatif dan sumatif berada di satu tabel `assessments` dengan `mode`; kategori dapat dikonfigurasi.
- [x] Kategori wajib punya mode; nama sama boleh dipakai sekali per mode; asesmen wajib memakai kategori dengan mode yang sama.
- [x] Tahun ajaran nilai diturunkan dari `semester_id`, tidak disimpan ganda.
- [x] Bobot absensi + formatif + sumatif = 100 per semester + mapel.
- [x] Nilai asesmen divalidasi 0..`max_score` dan dinormalisasi ke 0–100 saat dihitung.
- [x] Finalisasi diblokir jika komponen berbobot belum lengkap.
- [x] `final_grades` adalah snapshot; perubahan skema/asesmen tidak mengubah rapor final tanpa unlock.
- [x] Lock/unlock nilai dicatat di audit; unlock hanya Admin.
- [x] Nonaktifkan master hanya mengubah `is_active`; data tetap dapat diaktifkan kembali.
- [x] Hapus permanen master memakai guard relasi; data yang masih dipakai ditolak.
- [x] Jurnal, absensi, dan nilai final tidak memiliki hard delete.

---

## 8.1 Kebijakan Nonaktif dan Hapus

Dua aksi berbeda dan tidak boleh dicampur:

- **Nonaktifkan**: `is_active = false`, `deleted_at` tetap `NULL`. Baris muncul pada filter Nonaktif dan dapat diaktifkan kembali.
- **Hapus permanen**: `DELETE` fisik, hanya jika tidak ada relasi. Bila ada relasi, server mengembalikan `ConflictError` dengan saran Nonaktifkan.

Guard relasi utama (dicek di `data-access/master.ts` dan `data-access/grading.ts`):

| Entitas | Relasi yang memblokir hapus |
|---|---|
| Tahun ajaran | semester, kelas, aturan promosi, batch promosi |
| Semester | jadwal, susunan jam, draft generator, skema nilai, asesmen, event kalender, nilai final |
| Jurusan | kelas |
| Kelas | enrollment, jadwal, kurikulum, asesmen, nilai final, aturan promosi |
| Mapel | kurikulum, jadwal, asesmen, skema nilai, nilai final |
| Guru | jadwal, jurnal, pembagian JP, asesmen, skema nilai, nilai final, draft generator, event kalender, audit log, wali kelas, batch promosi |
| Siswa | enrollment, absensi, nilai, nilai final |
| Kategori nilai | asesmen |
| Skema nilai | nilai final |

Semua aksi `*.activate`, `*.deactivate`, dan `*.delete` dicatat di `audit_logs`. Enrollment tetap memakai soft delete (mengeluarkan siswa dari kelas) dengan audit; tidak ada hard delete pada data transaksi.

---

## 9. Migrasi dan Seed

```bash
npm run db:generate   # generate SQL migration dari schema
npm run db:migrate    # apply migration
npm run db:push       # alternatif untuk development
npm run db:seed       # seed admin, waka, guru, kelas, siswa, jadwal
```

Konfigurasi ada di `drizzle.config.ts`. Semua migration disimpan di `drizzle/` dan wajib di-commit.

Migration penilaian: `drizzle/0003_grading_assessment.sql` (enum, 5 tabel, index, constraint), `drizzle/0004_real_luminals.sql` (mode kategori wajib + unique nama/mode), dan `drizzle/0005_category_modes_backfill.sql` (backfill kategori ambigu). Seed penilaian bersifat idempotent: jika database sudah punya pengguna, `npm run db:seed` tetap memastikan kategori asesmen default (11 baris) dan skema nilai default untuk semester aktif tersedia.

