# Database Concept — SiJAR

| Field | Value |
|---|---|
| DBMS / ORM | PostgreSQL 16 (Neon) + Drizzle ORM |
| Driver | `@neondatabase/serverless` — HTTP untuk query, Pool/WebSocket untuk transaksi |
| Naming | `snake_case` tabel/kolom; `camelCase` property TS; PK UUID `gen_random_uuid()` |
| Audit kolom | `created_at`, `updated_at`, `deleted_at` (master/operasional); soft delete = `deleted_at IS NOT NULL` |
| Sumber aktual | `db/schema/*.ts` (auth, academic, curriculum, scheduling, grading, audit, enums), `drizzle/*.sql`, koneksi `lib/db.ts` |

## 1. Prinsip Desain

1. Histori tidak hilang: kelas siswa & jadwal lintas tahun = baris baru, bukan menimpa kolom.
2. Absensi exception: hanya ketidakhadiran disimpan; hadir = total siswa aktif kelas − baris absensi.
3. Jadwal adalah jangkar: jurnal terikat `schedule_id` + `date`; absensi terikat `journal_id`.
4. FK wajib; default `RESTRICT` untuk master historis; `ON DELETE CASCADE` hanya anak murni: `attendance_records`→`journals`, `user_roles`/`teacher_profiles`→`users`, `teaching_assignments`→`class_subjects`, `semester_days`/`schedule_generation_errors`/`semester_calendar_events`→`semesters`, `assessments`→`grade_entries`; detail lain lihat kontrak tiap tabel.
5. Index untuk query umum: jadwal guru/kelas per semester+hari; jurnal `(schedule_id, date)`; absensi `(journal_id)`/`(student_id)`; enrollment `(class_id, academic_year_id)`; penilaian per scope.
6. Transaksi atomik: jurnal+absensi, promosi massal, finalisasi/lock/unlock nilai, import massal, batch jadwal, hapus audit.
7. Snapshot guru: `journals.teacher_id` disalin dari jadwal saat jurnal dibuat.
8. Status aktif tunggal dijaga partial unique index (tahun ajaran, semester).
9. Bentrok jadwal divalidasi server (overlap interval); unique index `period_start` saja tidak cukup.
10. Daftar besar server-side: filter/cari di SQL, sorting whitelist, `limit`/`offset`, count terpisah untuk metadata; jangan tarik seluruh tabel ke aplikasi.

## 2. ERD Ringkas

```text
users ──< user_roles
users ─── teacher_profiles (1:1)
academic_years ──< semesters ──< schedules, semester_days, time_slots, semester_calendar_events, schedule_runs, schedule_generation_errors
academic_years ──< classes; departments ──< classes; subjects ──< schedules
classes ──< class_subjects >── subjects
class_subjects ──< teaching_assignments >── users(teacher)
session_patterns (katalog global per weekly_periods)
users(teacher) ──< teacher_subjects >── subjects
students ──< student_enrollments >── classes, academic_years, promotion_batches
classes ──< class_promotion_rules >── classes(to_class)
promotion_batches >── from_year, to_year
schedules ──< journals ──< attendance_records >── students
assessment_categories ──< assessments >── classes, subjects, semesters, users(teacher) ──< grade_entries >── students
grading_schemes >── semesters, subjects
final_grades >── students, semesters, subjects, classes, grading_schemes
audit_logs >── users(actor)
```

## 3. Enum (`db/schema/enums.ts`)

| Enum | Nilai |
|---|---|
| `role` | `ADMIN`, `GURU`, `WAKA_KURIKULUM` |
| `semester_name` | `GANJIL`, `GENAP` |
| `time_slot_kind` | `LESSON`, `BREAK`, `PRAYER` |
| `gender` | `L`, `P` |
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

`HADIR` bukan enum (kehadiran tidak disimpan; UI menampilkannya untuk siswa tanpa baris). Nama kategori asesmen tidak memakai enum (tabel `assessment_categories`).

## 4. Kontrak Tabel & Constraint

Konvensi: semua tabel punya PK `uuid` kecuali disebut PK komposit; `timestamptz` default `now()` untuk `created_at`/`updated_at`.

### Auth (`db/schema/auth.ts`)

- **`users`** — `email` varchar(255) UNIQUE (`users_email_unique`), `password_hash` NOT NULL, `name` NOT NULL, `is_active` default true, `deleted_at`; index `users_deleted_at_idx`.
- **`user_roles`** — `user_id` FK `users` CASCADE, `role` enum; UNIQUE `(user_id, role)` (`user_roles_user_role_uniq`), index `user_roles_user_idx`.
- **`teacher_profiles`** — PK/FK `user_id` `users` CASCADE; `nip` varchar(30) NULL (validasi unik NIP di aplikasi), `expertise_note` text NULL.

### Academic (`db/schema/academic.ts`)

- **`academic_years`** — `name` varchar(20) UNIQUE; `start_date`/`end_date` NOT NULL CHECK `end_date >= start_date`; `is_active` default false; `deleted_at`. Partial unique `academic_years_single_active` pada `(is_active) WHERE is_active=true`.
- **`semesters`** — FK `academic_year_id`; `name` enum; CHECK `end_date >= start_date`; `is_active`; `deleted_at`. UNIQUE `(academic_year_id, name)`; partial unique `semesters_single_active` WHERE `is_active=true`. **Aturan aplikasi: semester aktif harus pada tahun ajaran aktif.**
- **`departments`** — `code` varchar(20) UNIQUE, `name` varchar(100), `is_active`, `deleted_at`.
- **`subjects`** — `code` varchar(20) UNIQUE, `name` varchar(100), `is_active`, `deleted_at`.
- **`classes`** — FK `academic_year_id`, `department_id`; `grade_level` integer CHECK 7–12; `section` varchar(10) NOT NULL (boleh string kosong; label kelas = `<grade_level> <department.code>`); `homeroom_teacher_id` FK `users` ON DELETE SET NULL; `is_active`, `deleted_at`. UNIQUE `(academic_year_id, department_id, grade_level, section)`; index `classes_year_idx`, `classes_department_idx`.
- **`teacher_subjects`** — PK `(teacher_id, subject_id)`; FK `users`/`subjects` CASCADE; index `teacher_subjects_subject_idx`. Mapping izin guru–mapel dan validasi pilihan mapel jadwal.
- **`students`** — `nisn` varchar(20) UNIQUE, `name`, `gender` enum, `birth_date` date NULL, `is_active`, `deleted_at`. **Tidak ada `class_id`; kelas lewat enrollment.**
- **`student_enrollments`** — FK `student_id`, `class_id`, `academic_year_id`, `promotion_batch_id` NULL; `status` enum default `ACTIVE`; `deleted_at`. UNIQUE `(student_id, academic_year_id)` (`enrollments_student_year_unique`); index `enrollments_class_idx`, `enrollments_year_idx`, `enrollments_student_idx`, `enrollments_batch_idx`. Aturan: `class.academic_year_id = academic_year_id` (validasi server). Satu siswa satu kelas per tahun.
- **`class_promotion_rules`** — FK `from_class_id`, `to_class_id` NULL (lulus), `academic_year_from_id`, `academic_year_to_id`; `action` enum. UNIQUE `(from_class_id, academic_year_to_id)`.
- **`promotion_batches`** — FK `from_academic_year_id`, `to_academic_year_id`, `created_by`; `status` enum default `DRAFT`; `committed_at`, `cancelled_at`; `summary` jsonb `{promote, retain, graduate, transferred, droppedOut}`. Index `promotion_batches_year_idx`.

### Scheduling (`db/schema/scheduling.ts`)

- **`schedules`** — FK `semester_id`, `teacher_id`, `subject_id`, `class_id`; `day_of_week` smallint CHECK 1–7 (1=Senin); `period_start`/`period_end` NOT NULL CHECK `period_end >= period_start`; `room` varchar(50) NULL; `is_active` default true; `deleted_at` (soft delete). Partial unique `uq_schedule_teacher_slot` `(semester_id, teacher_id, day_of_week, period_start)` dan `uq_schedule_class_slot` `(semester_id, class_id, day_of_week, period_start)` WHERE `deleted_at IS NULL AND is_active=true`; index `idx_schedules_teacher_sem_day`, `idx_schedules_class_sem_day`.
  - Validasi overlap server per guru & kelas pada semester+hari sama, mengecualikan `id` yang diedit dan baris soft-deleted: `existing.period_start <= new.period_end AND existing.period_end >= new.period_start`.
  - Jika semester punya `time_slots` `LESSON`, `period_start`/`period_end` wajib merujuk nomor jam tersedia.
- **`journals`** — FK `schedule_id`, `date`, `teacher_id` (snapshot), `created_by`; `material`/`activity` NOT NULL, `notes` NULL. UNIQUE `(schedule_id, date)` (`uq_journal_schedule_date`); index `idx_journals_date`, `idx_journals_schedule_date`, `idx_journals_teacher`. Tanpa hard delete.
- **`attendance_records`** — FK `journal_id` CASCADE, `student_id`; `status` enum; `note` varchar(255) NULL. UNIQUE `(journal_id, student_id)`; index `idx_attendance_journal`, `idx_attendance_student`. Hanya 4 status tidak hadir.
- **`time_slots`** — FK `semester_id`; `day_of_week` CHECK 1–7; `label` varchar(64); `kind` enum default `LESSON`; `period_number` smallint NULL; `start_time`/`end_time` time NOT NULL; CHECK `end_time > start_time`; CHECK `(kind='LESSON' AND period_number BETWEEN 1 AND 20) OR (kind<>'LESSON' AND period_number IS NULL)`; partial unique `uq_time_slot_semester_day_period` `(semester_id, day_of_week, period_number) WHERE period_number IS NOT NULL`; index `idx_time_slots_semester_day`.
  - Aturan: susunan per hari; tidak overlap dalam satu hari (validasi server); `schedules.period_*` merujuk `period_number` pada hari tersebut; istirahat/sholat tidak membuat `schedules`; nomor jam yang dipakai jadwal aktif tidak dapat dihapus.
- **`semester_days`** — PK `(semester_id, day_of_week)`, FK `semester_id` CASCADE, CHECK day 1–7, `is_active` default true. 7 baris per semester; default aktif Senin–Jumat. Menonaktifkan hari berjadwal ditolak. Hari nonaktif tetap boleh punya `time_slots` tetapi diabaikan kalender/generator.
- **`session_patterns`** — `weekly_periods` smallint CHECK 1–40; `sizes` smallint[] NOT NULL CHECK `array_length(sizes,1) BETWEEN 1 AND 40`; `sort_order` default 0. UNIQUE `(weekly_periods, sizes)`; index `idx_session_patterns_weekly`. Invariant aplikasi: tiap elemen 1–40, disimpan terurut menurun, `SUM(sizes) = weekly_periods`.
- **`class_subjects`** (`db/schema/curriculum.ts`) — FK `class_id`/`subject_id` RESTRICT; `weekly_periods` smallint CHECK 1–40; `is_active`. UNIQUE `(class_id, subject_id)`; index `idx_class_subjects_subject`. Per kelas per tahun ajaran (berlaku kedua semester).
- **`teaching_assignments`** (`curriculum.ts`) — FK `class_subject_id` CASCADE, `teacher_id` RESTRICT; `weekly_periods` CHECK 1–40; `session_sizes` smallint[] NULL (override manual ukuran sesi). UNIQUE `(class_subject_id, teacher_id)`; index `idx_teaching_assignments_teacher`. Invariant: `SUM(weekly_periods) = class_subjects.weekly_periods`; guru wajib di `teacher_subjects`; jika `session_sizes` diisi tiap elemen 1–40 dan total = JP guru; NULL → ikut `session_patterns` untuk JP tersebut; tidak ada pola → fallback fleksibel (`maxConsecutive`). Generator wajib menempatkan tiap elemen sebagai blok utuh berurutan dalam satu hari dan tiap sesi assignment sama wajib di hari berbeda; pola feasible hanya jika jumlah sesi ≤ hari aktif dan tiap sesi muat di jam berurutan hari berbeda; tidak ada opsi feasible → readiness error, generate ditolak.
- **`schedule_runs`** — FK `semester_id`, `created_by`; `status` enum default `DRAFT`; `payload` jsonb (baris draft + slot gagal + opsi + `selectedPatterns`), `summary` jsonb; `committed_at`/`cancelled_at`. Index `idx_schedule_runs_semester_status`, `idx_schedule_runs_created`. Draft tidak mengubah `schedules` sampai commit. `DRAFT`/`CANCELLED` boleh hard delete + audit `schedule.run.delete`; `COMMITTED` dilindungi.
- **`schedule_generation_errors`** — PK/FK `semester_id` CASCADE; `message` text, `options` jsonb, `created_by`, timestamps. Satu baris per semester (upsert saat gagal), dihapus otomatis saat generate berikutnya berhasil; kegagalan audit `schedule.run.failed`.
- **`semester_calendar_events`** — FK `semester_id` CASCADE; `start_date`/`end_date` NOT NULL CHECK `end_date >= start_date`; `name` varchar(120); `kind` enum default `HOLIDAY`; `affects_journal` default true; `note` text; `created_by`. Index `idx_calendar_events_semester_range`. Rentang wajib di dalam semester & tidak overlap dengan event lain (server); `affects_journal=true` mengecualikan monitoring/coverage; jurnal existing tidak dihapus dan tetap di rekap.

### Grading (`db/schema/grading.ts`)

- **`assessment_categories`** — `name` varchar(80), `default_mode` enum NOT NULL, `sort_order` default 0, `is_active`, `deleted_at`. Partial unique `assessment_categories_name_mode_unique` `(name, default_mode) WHERE deleted_at IS NULL`; index `assessment_categories_active_idx`. Seed default 11 baris: Tugas (F), Kuis (F), Praktik (F/S), Proyek (F/S), Ulangan Harian (S), ASTS (S), ASAT (S), Lainnya (F/S). Nama sama boleh sekali per mode. Kategori dipakai asesmen tidak dihapus keras; mode tidak boleh diubah jika sudah dipakai.
- **`grading_schemes`** — FK `semester_id`, `subject_id`, `created_by`; `attendance_weight`, `formative_weight`, `summative_weight` numeric(5,2) default 0; `attendance_policy` enum default `ALPA_ONLY`; `kktp` numeric(5,2) NULL; `rounding` smallint CHECK 0–2 default 0; `is_active`, `deleted_at`. CHECK tiap bobot ≥0 dan total =100; partial unique `grading_schemes_semester_subject_unique` `(semester_id, subject_id) WHERE deleted_at IS NULL`; index `grading_schemes_subject_idx`. Fallback aplikasi: absensi 10%, formatif 40%, sumatif 50%, `ALPA_ONLY`, rounding 0.
- **`assessments`** — FK `semester_id`, `class_id`, `subject_id`, `teacher_id`, `category_id`, `created_by`; `mode` enum; `title` varchar(150); `date` NULL; `max_score` numeric(5,2) default 100 CHECK >0; `weight` numeric(5,2) NULL CHECK NULL OR ≥0; `status` enum default `DRAFT`; `deleted_at`. Partial unique `assessments_scope_title_unique` `(semester_id, class_id, subject_id, title) WHERE deleted_at IS NULL`; index `assessments_scope_idx`, `assessments_teacher_idx`, `assessments_category_idx`. Tahun ajaran diturunkan dari `semester_id`. Asesmen wajib memakai kategori bermode sama.
- **`grade_entries`** — PK `(assessment_id, student_id)`; FK `assessment_id` CASCADE, `student_id`, `updated_by`; `score` numeric(5,2) NULL CHECK NULL OR ≥0; `remedial_score` numeric(5,2) NULL CHECK NULL OR ≥0; `note` varchar(255); `updated_at`. Index `grade_entries_student_idx`. Validasi `score <= assessments.max_score` di server; normalisasi 0–100 saat hitung.
- **`final_grades`** — PK `(student_id, semester_id, subject_id)`; FK `student_id`, `semester_id`, `subject_id`, `class_id`, `scheme_id` ON DELETE SET NULL, `locked_by`; `formative_score`/`summative_score`/`attendance_score` NULL, `final_score` NOT NULL; `weights_snapshot` jsonb NOT NULL; `status` enum default `DRAFT`; `calculated_at`, `locked_at`, `updated_at`. CHECK semua skor 0–100; index `final_grades_scope_idx`. Snapshot bobot + kebijakan absensi agar rapor historis tidak berubah.

### Audit (`db/schema/audit.ts`)

- **`audit_logs`** — `actor_id` FK `users`, `action` varchar(50), `entity_type` varchar(50), `entity_id` uuid NULL, `payload` jsonb NULL, `created_at`. Index `audit_logs_created_idx`, `audit_logs_entity_idx`. Append-only untuk mutasi; Admin dapat hapus single/bulk-filter/purge-retensi dengan audit pengganti `audit.delete`/`audit.purge`.

## 5. Transaksi Kritis

### 5.1 Simpan jurnal + absensi (`data-access/journals.ts`)
```text
BEGIN
  validasi user guru pemilik jadwal (atau Admin)
  pastikan belum ada jurnal (schedule_id, date), kecuali edit jurnal sama
  INSERT journal (teacher_id = schedule.teacher_id)
  INSERT attendance_records hanya status != HADIR
  INSERT audit_logs bila edit
COMMIT
```
Semua siswa yang dimasukkan harus enrollment `ACTIVE` pada kelas jadwal dan tahun ajaran semester berjalan.

### 5.2 Commit promosi
```text
BEGIN
  lock/validate batch + tahun tujuan belum aktif
  INSERT promotion_batches COMMITTED
  untuk tiap enrollment ACTIVE tahun asal:
    PROMOTE/RETAIN -> INSERT enrollment baru (student, to_class, to_year, ACTIVE, batch)
    GRADUATE/TRANSFERRED/DROPPED_OUT -> UPDATE enrollment asal status akhir
    UPDATE enrollment asal COMPLETED (atau GRADUATED)
  INSERT audit_logs (promotion.commit)
COMMIT — rollback otomatis jika satu insert gagal
```

### 5.3 Cancel promosi
Hanya batch `COMMITTED`; tahun tujuan belum aktif. Hapus enrollment baru milik batch, kembalikan enrollment asal `ACTIVE` + kosongkan `promotion_batch_id`, batch `CANCELLED` + `cancelled_at`, audit.

### 5.4 Finalisasi nilai kelas-mapel
```text
BEGIN
  validasi finalize:nilai
  hitung formatif, sumatif, absensi, nilai akhir dari assessments + grade_entries + journals
  tolak jika komponen berbobot belum lengkap
  UPSERT final_grades (snapshot + weights_snapshot, status FINAL)
  INSERT audit_logs (nilai.finalize)
COMMIT
```

### 5.5 Lock / unlock nilai
- Lock: semua `final_grades` scope → `LOCKED`, set `locked_at`/`locked_by`; asesmen scope → `LOCKED`; audit `nilai.lock`.
- Unlock: hanya Admin, alasan wajib; final grades → `DRAFT`, asesmen → `SUBMITTED`; audit `nilai.unlock`.
- Selama ada final grade `FINAL`/`LOCKED`, perubahan asesmen & nilai siswa ditolak di data-access.

## 6. Rumus Penilaian (kanonik; implementasi `lib/grading/calculate.ts`)

```text
nilai_asesmen   = score / max_score × 100
nilai_formatif  = rata-rata berbobot asesmen FORMATIF (weight kosong = 1)
nilai_sumatif   = rata-rata berbobot asesmen SUMATIF (weight kosong = 1)
ALPA_ONLY       : nilai_absensi = (total_sesi − jumlah_ALPA) / total_sesi × 100
ALL_ABSENCES    : nilai_absensi = (total_sesi − sakit − izin − alpa − dispensasi) / total_sesi × 100
nilai_akhir     = (w_absensi×nilai_absensi + w_formatif×nilai_formatif + w_sumatif×nilai_sumatif) / 100
```
`total_sesi` = jumlah jurnal kelas+mapel+semester. Belum ada jurnal dan bobot absensi >0 → komponen absensi belum lengkap. Pembulatan mengikuti `grading_schemes.rounding` (0–2 desimal). `ALPA` mengurangi; `SAKIT`/`IZIN`/`DISPENSASI` tidak mengurangi pada `ALPA_ONLY`; `DISPENSASI` seperti hadir pada `ALPA_ONLY`.

## 7. Pola Query Penting (ringkas; implementasi di `data-access/*`)

- **Siswa aktif kelas (form jurnal):** `student_enrollments` join `students`; filter `class_id`, `academic_year_id`, `status='ACTIVE'`, `e.deleted_at IS NULL`, `s.deleted_at IS NULL`; order name.
- **Jadwal guru hari ini + status:** `schedules` join `subjects`/`classes` left join `journals` on `schedule_id`+`date`; filter teacher, semester aktif, `day_of_week`, `schedules.deleted_at IS NULL`; order `period_start`.
- **Coverage jurnal:** count `schedules` left join `journals` tanggal; filter semester, day, `deleted_at IS NULL`.
- **Rekap absensi per siswa:** `attendance_records` join `journals`/`students`; filter tanggal range + optional class via enrollment tahun; agregasi `COUNT(*) FILTER (WHERE status=...)`; group siswa; order name.
- **Nilai siswa per kelas+mapel+semester:** enrollment ACTIVE join students/classes cross join `assessments` (semester/class/subject, `deleted_at IS NULL`) left join `grade_entries`; order siswa, mode, date.

## 8. Invariant & Checklist Review

- [x] Tidak ada `class_id` di `students`; absensi hanya menyimpan tidak hadir.
- [x] Satu jurnal per `(schedule_id, date)`; satu enrollment per `(student_id, academic_year_id)`.
- [x] Hanya satu `academic_years.is_active=true` dan satu `semesters.is_active=true`; semester aktif pada tahun ajaran aktif.
- [x] `journals.teacher_id` snapshot; `attendance_records` cascade jika jurnal dihapus (namun jurnal tidak di-hard-delete).
- [x] Tidak ada hard delete master berhistori; jurnal/absensi/nilai final tanpa hard delete.
- [x] Overlap jadwal guru & kelas divalidasi server; `period_start/end` merujuk `period_number` hari tersebut.
- [x] Enrollment `class.academic_year_id = enrollment.academic_year_id` (server).
- [x] Susunan jam tidak overlap; nomor jam unik per hari per semester; istirahat/sholat di `time_slots` bukan `schedules`.
- [x] Hari aktif punya ≥1 `LESSON` sebelum generator; menonaktifkan hari berjadwal ditolak.
- [x] JP assignment = JP `class_subject`; guru terpetakan `teacher_subjects`; total JP efektif kelas = kapasitas minggu (kekurangan & kelebihan error).
- [x] Draft `schedule_runs` tidak mengubah `schedules` sebelum commit; `DRAFT`/`CANCELLED` boleh dihapus, `COMMITTED` dilindungi.
- [x] Event kalender di dalam semester, tidak overlap, `end>=start`; libur tidak menghapus jurnal.
- [x] Formatif/sumatif satu tabel `assessments` dengan `mode`; kategori dapat dikonfigurasi, wajib bermode, nama sama sekali per mode; asesmen wajib kategori bermode sama.
- [x] Tahun ajaran nilai diturunkan dari `semester_id`; bobot total 100 per semester+mapel.
- [x] Nilai divalidasi 0..`max_score` dan dinormalisasi 0–100; finalisasi diblokir bila komponen berbobot belum lengkap.
- [x] `final_grades` snapshot; perubahan skema/asesmen tidak mengubah rapor final tanpa unlock; lock/unlock audit, unlock hanya Admin.
- [x] Nonaktifkan master hanya `is_active`; hapus permanen pakai guard relasi.

## 9. Kebijakan Nonaktif & Hapus

- **Nonaktifkan**: `is_active=false`, `deleted_at` tetap NULL; muncul di filter Nonaktif, dapat diaktifkan kembali.
- **Hapus permanen**: `DELETE` fisik hanya tanpa relasi; jika ada relasi server mengembalikan `ConflictError` + saran Nonaktifkan.
- Guard dicek di `data-access/master.ts` dan `data-access/grading.ts`:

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

Semua `*.activate`/`*.deactivate`/`*.delete` dicatat di `audit_logs`. Enrollment memakai soft delete + audit; tidak ada hard delete data transaksi.

## 10. Migrasi & Seed

```bash
npm run db:generate   # SQL migration dari schema
npm run db:migrate    # apply migration
npm run db:push       # alternatif development
npm run db:seed       # seed pilot + kategori/skema default
```
Konfigurasi `drizzle.config.ts`; semua migration di `drizzle/` wajib commit. Seed penilaian idempotent: jika DB sudah punya pengguna, seed tetap memastikan 11 kategori asesmen + skema nilai default semester aktif tersedia. Riwayat migration: `docs/ARCHIVE.md`.
