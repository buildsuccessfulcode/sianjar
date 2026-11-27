# Rencana Fitur Penilaian Siswa — Bahan Diskusi

| Field | Value |
|---|---|
| Status | **DIPUTUSKAN** — hasil diskusi dengan Waka Kurikulum; menjadi acuan implementasi |
| Tanggal | 2026-10-29 (diperbarui 2026-11-27) |
| Konteks | Penambahan modul nilai: asesmen formatif, asesmen sumatif, absensi, dan nilai rapor |
| Dokumen terkait | [prd.md](./prd.md), [database-concept.md](./database-concept.md), [ui-ux-concept.md](./ui-ux-concept.md), [architecture.md](./architecture.md) |

> Dokumen ini sudah memuat keputusan final. Ringkasan keputusan ada di Bagian 0; detail implementasi mengikuti `prd.md`, `database-concept.md`, `ui-ux-concept.md`, dan `architecture.md`.

---

## 0. Keputusan Final (2026-11-27)

Keputusan hasil diskusi dengan Waka Kurikulum:

| Topik | Keputusan |
|---|---|
| Formatif dan sumatif | **Keduanya masuk perhitungan nilai rapor** |
| Model asesmen | Satu tabel `assessments` dengan `mode = FORMATIF \| SUMATIF` |
| Nama asesmen | Tabel `assessment_categories` (dapat dikelola, mode wajib) + `title` bebas |
| Skema bobot | Per **semester + mapel**; tiga komponen: absensi, formatif, sumatif |
| Bobot | Persentase 0–100; total ketiga komponen = 100 |
| Kebijakan absensi | `ALPA_ONLY` (default) atau `ALL_ABSENCES`; dapat diatur per skema |
| Komponen kosong | **Finalisasi diblokir** sampai komponen berbobot lengkap |
| Bobot internal asesmen | Opsional per asesmen; default sama rata |
| Nilai akhir | Snapshot `final_grades`; status `DRAFT` → `FINAL` → `LOCKED` |
| Unlock | Hanya Admin, dengan alasan dan audit |
| P5/PKL/UKK | Di luar fase 1; model terpisah |

### 0.1 Kebijakan absensi

Rekomendasi kesiswaan dan kurikulum:

- `ALPA` adalah ketidakhadiran tanpa alasan sah dan **mengurangi** nilai kehadiran.
- `SAKIT`, `IZIN`, dan `DISPENSASI` adalah alasan sah dan **tidak mengurangi** nilai akademik, tetapi tetap dicatat.
- `DISPENSASI` untuk kegiatan sekolah diperlakukan seperti hadir.
- Kebijakan `ALL_ABSENCES` tetap tersedia untuk sekolah yang ingin semua ketidakhadiran mengurangi nilai, tetapi bukan default.

Rumus:

```text
ALPA_ONLY:
  nilai_absensi = (total_sesi - jumlah_ALPA) / total_sesi × 100

ALL_ABSENCES:
  nilai_absensi = (total_sesi - sakit - izin - alpa - dispensasi)
                  / total_sesi × 100
```

`total_sesi` dihitung dari jurnal per kelas + mapel + semester. Jika belum ada jurnal dan bobot absensi > 0, komponen absensi dianggap belum lengkap.

### 0.2 Rumus nilai akhir

```text
nilai_formatif = rata-rata berbobot asesmen FORMATIF
nilai_sumatif  = rata-rata berbobot asesmen SUMATIF
nilai_akhir    = (w_absensi × nilai_absensi
                 + w_formatif × nilai_formatif
                 + w_sumatif × nilai_sumatif) / 100
```

- Asesmen dengan `weight` kosong dihitung dengan bobot 1.
- Nilai asesmen dinormalisasi ke 0–100: `score / max_score × 100`.
- Pembulatan mengikuti `grading_schemes.rounding`.
- Jika komponen berbobot belum lengkap, nilai akhir ditandai belum lengkap dan finalisasi ditolak.

### 0.3 Cakupan implementasi fase 1

- Master kategori asesmen.
- Skema bobot per semester + mapel.
- CRUD asesmen formatif/sumatif.
- Grid input nilai per asesmen.
- Rekap komponen dan finalisasi nilai per kelas + mapel.
- Snapshot, lock, unlock dengan audit.
- Hak akses Admin, Waka Kurikulum, dan Guru pemilik jadwal.

Di luar fase 1: P5, PKL, UKK, remedial otomatis, ranking, akses siswa/orang tua, dan integrasi nilai ke promosi.

---

## 1. Ringkasan Eksekutif

Fitur penilaian **layak dan memungkinkan** ditambahkan ke SiJAR. Struktur data yang ada (`classes`, `subjects`, `semesters`, `schedules`, `student_enrollments`) sudah menjadi fondasi yang tepat.

Rekomendasi utama:

1. **Jangan menyimpan nilai sebagai satu kolom di tabel siswa.** Simpan sebagai **asesmen** (kegiatan penilaian) dan **entri nilai per siswa**.
2. Bedakan **formatif** (tugas, kuis, observasi) dan **sumatif** (ulangan, ASTS, ASAT). Tidak semua formatif harus masuk nilai rapor.
3. Buat **bobot penilaian yang dapat dikonfigurasi** per tahun/semester/mapel, bukan hardcode.
4. Simpan **snapshot nilai akhir** untuk rapor agar nilai historis tidak berubah saat guru mengedit.
5. Neon Free (1 GB/project, 100 CU-hours/bulan) **cukup untuk satu tahun pelajaran**, bahkan dengan penilaian detail. Perkiraan: 80–280 MB/tahun tergantung jumlah asesmen.

Yang perlu diputuskan sekolah bukan lagi "bisa atau tidak", tetapi **kebijakan penilaian**: komponen apa saja, bobotnya, siapa yang mengisi, siapa yang mengunci rapor, dan apakah P5/PKL/UKK masuk fase pertama.

---

## 2. Pemetaan Kurikulum

### 2.1 Istilah

| Istilah | Kepanjangan / makna | Sifat | Peran umum |
|---|---|---|---|
| Tugas | Tugas harian/pekanan | Formatif | Umpan balik; boleh tidak masuk nilai akhir |
| Kuis | Kuis singkat | Formatif | Umpan balik |
| Praktik | Praktik laboratorium/bengkel | Formatif atau sumatif | Tergantung kebijakan mapel |
| Proyek | Proyek pembelajaran | Formatif atau sumatif | Sering berbobot |
| Ulangan | Sumatif lingkup materi / per bab | Sumatif | Masuk nilai akhir |
| ASTS | Asesmen Sumatif Tengah Semester | Sumatif | Masuk nilai akhir |
| ASAT | Asesmen Sumatif Akhir Tahun | Sumatif | Masuk nilai akhir |
| ASAS | Asesmen Sumatif Akhir Semester | Sumatif | Istilah lain untuk sumatif akhir semester |
| PKL / Prakerin | Praktik Kerja Lapangan | Sumatif khusus | Biasanya terpisah dari rapor mapel |
| UKK | Uji Kompetensi Keahlian | Sumatif khusus | Sering menjadi syarat kelulusan |
| P5 | Projek Penguatan Profil Pelajar Pancasila | Sumatif projek | **Terpisah** dari nilai mapel |

Catatan: istilah antar sekolah bisa berbeda (PTS/PAS/PAT vs ASTS/ASAS/ASAT). Sistem harus memakai **kategori yang dapat dikonfigurasi**, bukan mengunci satu istilah.

### 2.2 Prinsip penilaian yang disarankan

1. **Formatif dan sumatif sama-sama masuk nilai rapor**, sesuai keputusan Waka Kurikulum. Bobotnya diatur di skema penilaian.
2. **Nilai akhir adalah turunan**, bukan input langsung. Guru menginput komponen; sistem menghitung.
3. **Bobot fleksibel per semester + mapel.** Mapel praktik dan mapel umum bisa punya bobot berbeda.
4. **Nilai rapor adalah snapshot.** Setelah difinalisasi, perubahan komponen tidak boleh mengubah rapor lama tanpa proses unlock dan audit.
5. **P5, PKL, dan UKK tidak dicampur** ke nilai mapel reguler.

### 2.3 Rumus yang diusulkan

```text
nilai_kategori = rata-rata asesmen dalam kategori
                 (berbobot jika asesmen punya bobot internal)

nilai_akhir = Σ(nilai_kategori × bobot_kategori)
              / Σ(bobot_kategori)
```

Contoh kebijakan:

| Kategori | Bobot |
|---|---|
| Tugas / formatif | 30% |
| Ulangan / sumatif lingkup materi | 20% |
| ASTS | 20% |
| ASAT | 30% |

Aturan tambahan yang perlu diputuskan:

- Pembulatan: 0, 1, atau 2 desimal; metode pembulatan.
- Jika satu kategori belum ada nilainya: renormalisasi bobot atau tandai belum lengkap.
- KKTP/KKM: batas tuntas per mapel.
- Remedial: nilai akhir memakai nilai asli, nilai remedial, atau nilai maksimum tertentu.
- Predikat: A/B/C/D atau cukup angka.

---

## 3. Keputusan yang Perlu Diambil Sekolah

Bagian ini adalah **bahan utama rapat**. Setiap pertanyaan disertai opsi, dampak, dan rekomendasi.

### Pertanyaan 1 — Cakupan nilai

**Pertanyaan:** Nilai akhir cukup per **mapel per semester**, atau harus sampai **Tujuan Pembelajaran (TP) / lingkup materi**?

- **Opsi A — Nilai mapel per semester.** Guru menginput komponen; sistem menghitung nilai akhir mapel. Paling sederhana.
- **Opsi B — Nilai per TP/lingkup materi.** Nilai dipecah per TP, lalu diagregasi. Lebih sesuai Kurikulum Merdeka, tetapi menambah tabel dan beban input.
- **Opsi C — Keduanya, bertahap.** Fase 1 mapel; struktur TP disiapkan untuk fase 2.

**Rekomendasi:** **Opsi C**. Mulai dari nilai mapel, tetapi desain data tidak menutup kemungkinan penilaian per TP.

**Dampak:** Opsi B menambah kompleksitas input dan volume data 2–5 kali lipat. Opsi A lebih cepat diadopsi guru.

---

### Pertanyaan 2 — Komponen dan bobot

**Pertanyaan:** Komponen apa saja yang dinilai, dan berapa bobotnya?

Contoh yang perlu disepakati:

| Komponen | Apakah masuk nilai akhir? | Bobot |
|---|---|---|
| Tugas | Ya / Tidak | ...% |
| Kuis | Ya / Tidak | ...% |
| Praktik | Ya / Tidak | ...% |
| Proyek | Ya / Tidak | ...% |
| Ulangan | Ya | ...% |
| ASTS | Ya | ...% |
| ASAT | Ya | ...% |

**Pertanyaan turunan:**

- Apakah bobot sama untuk semua mapel, atau berbeda per mapel/jurusan?
- Apakah guru boleh mengubah bobot, atau hanya Admin/Waka?
- Apakah bobot ditetapkan per tahun ajaran atau sekali untuk seterusnya?
- Apakah bobot boleh diubah setelah nilai diisi? Jika ya, bagaimana mencegah rapor berubah?

**Keputusan:** Bobot ditetapkan **Admin/Waka per semester + mapel** (tahun ajaran diturunkan dari semester). Guru tidak mengubah bobot; guru hanya mengisi nilai. Perubahan bobot setelah finalisasi tidak mengubah snapshot rapor; unlock + audit diperlukan untuk menghitung ulang.

---

### Pertanyaan 3 — Formatif masuk rapor atau tidak

**Keputusan:** **Formatif dan sumatif sama-sama masuk nilai akhir.** Tidak ada flag `counts_toward_final` pada fase 1. Bobot formatif dan sumatif diatur di `grading_schemes` per semester + mapel. Jika sekolah ingin mengecualikan suatu asesmen, asesmen tersebut tidak perlu dibuat atau bobot internalnya diatur 0.

---

### Pertanyaan 4 — KKTP, remedial, dan ketuntasan

**Pertanyaan:**

- Berapa KKTP/KKM per mapel?
- Apakah siswa di bawah KKTP wajib remedial?
- Nilai setelah remedial memakai nilai asli, nilai remedial, atau dibatasi (mis. maksimal 75)?
- Apakah remedial dicatat terpisah atau menimpa nilai asli?
- Apakah ketidakhadiran memengaruhi nilai (mis. nilai 0 untuk ALPA pada asesmen)?

**Rekomendasi:** Simpan `score` asli dan `remedial_score` terpisah. Nilai akhir memakai kebijakan yang disepakati. Jangan menimpa nilai asli agar audit tetap jelas.

---

### Pertanyaan 5 — Format rapor

**Pertanyaan:**

- Apakah rapor cukup berisi angka, atau juga predikat dan deskripsi?
- Deskripsi capaian: otomatis dari nilai tertinggi/terendah, atau ditulis guru?
- Apakah perlu catatan wali kelas?
- Apakah perlu rekap kehadiran di rapor?
- Apakah rapor dicetak PDF, Excel, atau cukup tampil di aplikasi?
- Apakah perlu ranking? Jika ya, ranking kelas atau angkatan?

**Rekomendasi fase 1:** angka + predikat + deskripsi manual guru + rekap kehadiran. Ranking tidak disimpan permanen; dihitung saat dibutuhkan. PDF/Excel menyusul setelah format disepakati.

---

### Pertanyaan 6 — P5, PKL, dan UKK

**Pertanyaan:** Apakah ketiganya masuk fase pertama?

- **P5** membutuhkan dimensi, subelemen, dan deskripsi projek.
- **PKL** membutuhkan penilaian dari pembimbing sekolah dan industri.
- **UKK** membutuhkan penilaian penguji eksternal dan status kompeten/belum kompeten.

**Rekomendasi:** **Fase 1 hanya mapel reguler.** P5/PKL/UKK masuk fase lanjutan karena model penilaiannya berbeda dan melibatkan pihak eksternal.

---

### Pertanyaan 7 — Siapa yang mengisi, memfinalisasi, dan mengunci

**Pertanyaan:**

- Guru mapel mengisi nilai untuk kelas/mapel yang diajar. Apakah ada guru tim untuk satu kelas/mapel?
- Siapa yang boleh membuat asesmen: guru, Waka, atau Admin?
- Siapa yang memfinalisasi nilai: guru, wali kelas, Waka, atau Admin?
- Setelah finalisasi, siapa yang boleh membuka kembali? Apakah perlu alasan dan audit?
- Apakah wali kelas perlu akses melihat/merekap semua mapel di kelasnya?

**Rekomendasi:**

- Guru pemilik jadwal/kelas-mapel: input dan submit.
- Wali kelas (via `classes.homeroom_teacher_id`): melihat dan merekap, bukan mengubah nilai mapel.
- Waka/Admin: finalisasi, lock, unlock dengan audit.
- Setelah lock, hanya Admin yang dapat membuka, dengan alasan wajib.

---

### Pertanyaan 8 — Data lama dan migrasi

**Pertanyaan:**

- Apakah sekolah sudah punya nilai dalam Excel? Formatnya seperti apa?
- Apakah nilai tahun-tahun sebelumnya perlu diimpor?
- Apakah nilai yang sudah ada harus dipertahankan sebagai arsip atau dihitung ulang?
- Siapa PIC data dan berapa lama proses migrasi?

**Rekomendasi:** Fase 1 mulai dari tahun ajaran berjalan. Data lama diimpor sebagai **snapshot nilai akhir**, bukan komponen, untuk menghindari ketidakpastian bobot.

---

### Pertanyaan 9 — Kebijakan ASAT, kenaikan kelas, dan kelulusan

**Pertanyaan:**

- Apakah ASAT wajib untuk semua tingkat?
- Apakah nilai ASAT menjadi syarat kenaikan kelas?
- Apakah nilai kelas 12 memakai ASAT, UKK, atau keduanya?
- Apakah sistem perlu otomatis menandai siswa tidak tuntas?
- Apakah nilai memengaruhi proses promosi yang sudah ada?

**Rekomendasi:** Fase 1 tidak mengubah aturan promosi. Nilai hanya menyediakan data; integrasi nilai ke promosi diputuskan terpisah setelah kebijakan sekolah jelas.

---

### Pertanyaan 10 — Akses dan privasi nilai

**Pertanyaan:**

- Siapa yang boleh melihat nilai siswa? Guru mapel, wali kelas, siswa, orang tua?
- Apakah siswa/orang tua perlu login sendiri? Saat ini peran hanya Admin, Guru, Waka.
- Apakah nilai bisa diekspor oleh guru? Apakah perlu pembatasan?
- Apakah perlu jejak audit untuk setiap perubahan nilai, atau cukup perubahan finalisasi?

**Rekomendasi:** Fase 1 hanya Admin, Waka, dan Guru (sesuai kepemilikan). Akses siswa/orang tua memerlukan peran dan alur baru; jadikan fase terpisah. Audit per sel nilai terlalu mahal; audit pada submit/finalisasi/unlock/import.

---

### Pertanyaan 11 — Volume dan pilot

**Pertanyaan:**

- Berapa jumlah siswa, kelas, dan mapel per semester yang realistis?
- Berapa jumlah asesmen per mapel per semester yang diinginkan?
- Kelas mana yang menjadi pilot?
- Kapan target mulai dan selesai?
- Apakah ada masa uji coba sebelum semua guru memakai?

**Rekomendasi:** Pilot 2–3 kelas dan 3–5 mapel selama satu semester. Ukur waktu input guru dan kelengkapan nilai sebelum rollout.

---

## 4. Rekomendasi Desain Data

### 4.1 Prinsip

1. **Asesmen adalah jangkar**, seperti jurnal pada absensi.
2. **Nilai adalah entri per siswa per asesmen**, bukan kolom di siswa.
3. **Nilai akhir adalah snapshot terpisah** untuk rapor.
4. **Composite primary key** pada tabel nilai untuk menghemat storage.
5. **Cascade terbatas:** entri nilai boleh ikut terhapus jika asesmen dihapus; siswa dan mapel memakai `RESTRICT`.

### 4.2 ERD ringkas

```text
assessment_categories ──< assessments ──< grade_entries >── students
                              │
                              ├── semesters (tahun ajaran diturunkan)
                              ├── classes
                              ├── subjects
                              └── users (guru)

grading_schemes >── semesters, subjects
final_grades >── students, classes, subjects, semesters, grading_schemes
```

### 4.3 Enum baru

| Enum | Nilai |
|---|---|
| `assessment_mode` | `FORMATIF`, `SUMATIF` |
| `assessment_status` | `DRAFT`, `SUBMITTED`, `LOCKED` |
| `final_grade_status` | `DRAFT`, `FINAL`, `LOCKED` |
| `attendance_policy` | `ALPA_ONLY`, `ALL_ABSENCES` |

Nama kategori asesmen tidak memakai enum. Kategori disimpan di tabel `assessment_categories` agar istilah sekolah (PTS/PAS/PAT vs ASTS/ASAS/ASAT) dapat dikonfigurasi. Setiap kategori wajib memiliki mode `FORMATIF` atau `SUMATIF`; nama yang sama boleh dipakai sekali per mode (mis. Praktik Formatif dan Praktik Sumatif). Saat membuat asesmen, dropdown kategori difilter sesuai mode yang dipilih.

### 4.4 Tabel `grading_schemes`

Menyimpan kebijakan bobot per semester + mapel.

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
| `rounding` | smallint | NOT NULL DEFAULT 0 (jumlah desimal) |
| `is_active` | boolean | NOT NULL DEFAULT true |
| `created_by` | uuid | FK `users(id)` |
| `created_at`, `updated_at` | timestamptz | NOT NULL DEFAULT now() |
| `deleted_at` | timestamptz | NULL |

Constraint:
- Setiap bobot >= 0 dan total ketiga bobot = 100.
- Satu kombinasi semester + mapel hanya satu skema aktif (partial unique index pada `deleted_at IS NULL`).

### 4.5 Tabel `assessments`

Satu baris per kegiatan penilaian per kelas. Tahun ajaran diturunkan dari `semester_id`, tidak disimpan ganda.

| Kolom | Tipe | Constraint |
|---|---|---|
| `id` | uuid | PK |
| `semester_id` | uuid | FK `semesters(id)` |
| `class_id` | uuid | FK `classes(id)` |
| `subject_id` | uuid | FK `subjects(id)` |
| `teacher_id` | uuid | FK `users(id)` |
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

Constraint dan index:
- CHECK `max_score > 0` dan `weight IS NULL OR weight >= 0`.
- UNIQUE `(semester_id, class_id, subject_id, title)` WHERE `deleted_at IS NULL`.
- Index `(semester_id, class_id, subject_id)`, `(teacher_id, semester_id)`, `(category_id)`.
- Tidak ada `counts_toward_final`; formatif dan sumatif sama-sama masuk perhitungan sesuai bobot skema.

### 4.6 Tabel `grade_entries`

| Kolom | Tipe | Constraint |
|---|---|---|
| `assessment_id` | uuid | FK `assessments(id)` ON DELETE CASCADE |
| `student_id` | uuid | FK `students(id)` ON DELETE RESTRICT |
| `score` | numeric(5,2) | NULL |
| `remedial_score` | numeric(5,2) | NULL |
| `note` | varchar(255) | NULL |
| `updated_by` | uuid | FK `users(id)` |
| `updated_at` | timestamptz | NOT NULL DEFAULT now() |

Constraint dan index:
- PK komposit `(assessment_id, student_id)`.
- CHECK `score IS NULL OR score >= 0`.
- CHECK `remedial_score IS NULL OR remedial_score >= 0`.
- Index `(student_id)` untuk rapor dan rekap siswa.

Catatan: validasi `score <= assessment.max_score` dilakukan di server, karena melibatkan tabel lain. Nilai dinormalisasi ke 0–100 saat perhitungan.

### 4.7 Tabel `final_grades`

Snapshot nilai akhir untuk rapor.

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

Constraint dan index:
- PK komposit `(student_id, semester_id, subject_id)`.
- Index `(semester_id, class_id, subject_id)` untuk rekap kelas/mapel.
- CHECK setiap skor 0–100.
- `weights_snapshot` menyimpan bobot dan kebijakan absensi saat finalisasi.

### 4.8 Opsional: penilaian per TP

Jika sekolah memilih nilai per Tujuan Pembelajaran, tambahkan:

- `learning_objectives` — TP per mapel/fase/tingkat.
- `assessment_objectives` — relasi asesmen ke TP (many-to-many).
- `objective_scores` — nilai per siswa per TP.

Ini menambah volume dan kompleksitas. Jangan dimasukkan ke fase 1 kecuali sekolah sudah yakin.

### 4.9 Opsional: P5, PKL, UKK

Model terpisah, jangan dicampur ke `assessments` mapel:

- P5: projek, dimensi, subelemen, catatan proses, nilai akhir projek.
- PKL: tempat, pembimbing sekolah, pembimbing industri, komponen nilai, status.
- UKK: skema uji, penguji, status kompeten/belum kompeten, sertifikat.

---

## 5. Alur Pengguna dan UI

### 5.1 Rute yang diimplementasikan

| Rute | Pengguna | Isi |
|---|---|---|
| `/nilai` | Guru, Waka, Admin | Daftar kelas-mapel + progres input + status final |
| `/nilai/[classId]/[subjectId]` | Guru pengampu, wali kelas, Waka, Admin | Daftar asesmen, rekap komponen, finalisasi/lock/unlock |
| `/nilai/[classId]/[subjectId]/export` | Guru pengampu, wali kelas, Waka, Admin | Unduh daftar nilai akhir `.xlsx` dari snapshot (`FINAL`/`LOCKED`) |
| `/nilai/asesmen/[assessmentId]` | Guru pengampu, Waka (read-only kecuali mengajar), Admin | Grid input nilai satu asesmen |
| `/nilai/skema` | Admin, Waka | Bobot absensi/formatif/sumatif per semester + mapel, KKTP, kebijakan absensi |
| `/nilai/kategori` | Admin, Waka | Master kategori asesmen |

Fase lanjutan: `/rapor/[studentId]`, `/rapor/kelas/[classId]`, ranking, import nilai, dan rekap semua mapel per kelas.

### 5.2 Komponen UI

- **Assessment form:** mode dipilih lebih dulu; kategori difilter sesuai mode, lalu judul, tanggal, nilai maksimum, bobot internal.
- **Grade grid:** baris siswa; input nilai dan catatan; indikator terisi/kosong; simpan.
- **Progress card:** jumlah siswa dinilai per asesmen, kelengkapan nilai, status final.
- **Scheme form:** bobot absensi/formatif/sumatif (total 100%), kebijakan absensi, KKTP, pembulatan.
- **Finalization card:** blokir jika belum lengkap; finalisasi, lock, unlock dengan alasan.
- **Kategori form:** nama, mode wajib (Formatif/Sumatif), urutan. Nama unik per mode.

### 5.3 Perilaku penting

- Simpan nilai memperbarui status asesmen menjadi `SUBMITTED` jika semua siswa terisi, selain itu `DRAFT`.
- Finalisasi menghitung `final_grades` dan mengubah status menjadi `FINAL`; snapshot bobot disimpan.
- Lock mencegah perubahan; unlock hanya Admin dengan alasan + audit.
- Unduh nilai akhir tersedia setelah `FINAL`/`LOCKED`, memakai snapshot `final_grades`, dan ditolak (`409`) bila belum difinalisasi.
- Perubahan skema/asesmen ditolak selama final grades berstatus `FINAL`/`LOCKED`.
- Semua form memakai native `<form>` + Server Action + Zod, sesuai arsitektur proyek.

---

## 6. Otorisasi dan RBAC

### 6.1 Permission baru

| Permission | ADMIN | WAKA_KURIKULUM | GURU |
|---|---|---|---|
| `read:nilai_own` | Ya | Ya | Ya |
| `manage:nilai_own` | Ya | Ya (jika mengajar) | Ya (kelas/mapel sendiri) |
| `read:nilai_all` | Ya | Ya | Tidak |
| `manage:assessment_categories` | Ya | Ya | Tidak |
| `manage:grading_scheme` | Ya | Ya | Tidak |
| `finalize:nilai` | Ya | Ya | Tidak |
| `read:rapor` | Ya | Ya | Ya (kelas/mapel sendiri) |

Catatan: **wali kelas bukan role baru**. Wali kelas adalah `classes.homeroom_teacher_id`, sehingga aksesnya memakai pengecekan kepemilikan, bukan role.

### 6.2 Aturan kepemilikan

- Guru hanya boleh membuat asesmen dan mengisi nilai untuk kombinasi **class + subject + semester** yang ada di `schedules` miliknya.
- Jika ada guru tim, tentukan satu pemilik asesmen atau tambahkan tabel `assessment_teachers`. Fase 1: satu pemilik.
- Setiap Server Action wajib memanggil `assertPermission()` dan memeriksa kepemilikan resource.
- Validasi siswa: siswa harus terdaftar aktif di kelas dan tahun ajaran yang sesuai.
- Validasi nilai: `0 <= score <= max_score`.

---

## 7. Analisis Data dan Kapasitas Neon Free

### 7.1 Limit Neon Free saat ini

| Item | Limit |
|---|---|
| Storage | 1 GB per project (20 GB total per akun) |
| Compute | 100 CU-hours per project per bulan |
| Egress | 5 GB per project per bulan |
| Scale to zero | Setelah 5 menit tidak aktif |
| History window | 6 jam, 1 GB |

Jika storage melewati 1 GB, **write diblokir** sampai upgrade. Data tidak dihapus.

### 7.2 Estimasi volume nilai

Asumsi: 1.500 siswa, 15 mapel/semester, 2 semester/tahun.

| Skenario | Baris/tahun | Estimasi storage |
|---|---|---|
| Nilai akhir rapor saja | ~45.000 | ~10–20 MB |
| 5 asesmen/mapel/semester | ~225.000 | ~50–80 MB |
| 10 asesmen/mapel/semester | ~450.000 | ~80–140 MB |
| 20 asesmen/mapel/semester | ~900.000 | ~160–280 MB |

Estimasi memakai asumsi ~120–180 byte per baris termasuk index. Angka aktual bergantung pada jumlah mapel, asesmen, dan index.

### 7.3 Kesimpulan kapasitas

- **Satu tahun pelajaran sangat aman.**
- Dengan 10 asesmen/mapel/semester, masih ada ruang untuk beberapa tahun bersama data jurnal/absensi.
- Jika hanya nilai rapor, 1 GB dapat bertahan belasan tahun.
- Risiko utama bukan volume nilai, melainkan:
  - audit log yang tidak dibatasi;
  - soft delete pada tabel besar;
  - index yang tidak terpakai;
  - file/lampiran yang disimpan di database;
  - update berulang yang menimbulkan bloat.

### 7.4 Guardrail performa

1. Bulk upsert nilai dalam satu transaksi per asesmen/kelas.
2. Ambil grid nilai dengan satu query join, hindari N+1.
3. Jangan index kolom `score`.
4. Pagination server-side untuk rekap.
5. Export Excel streaming dan dibatasi.
6. Pantau `pg_database_size(current_database())` dan ukuran per tabel.
7. Jaga pemakaian storage di bawah 70–80% dari 1 GB.
8. Audit hanya pada submit, finalisasi, unlock, import, dan perubahan skema.
9. Jangan menyimpan file di database; gunakan object storage bila diperlukan.
10. Partitioning belum perlu; pertimbangkan jika data lintas tahun melewati ~5 juta baris.

---

## 8. Rencana Implementasi Bertahap

Estimasi bersifat kasar dan bergantung pada keputusan sekolah.

### Fase 0 — Keputusan kebijakan (1–2 minggu)

- Rapat dengan sekolah membahas Bagian 3 dan checklist Bagian 11.
- Tetapkan cakupan, bobot, KKTP, alur finalisasi, dan format rapor.
- Pilih kelas/mapel pilot.
- Tunjuk PIC data.

**Output:** keputusan tertulis yang dipindahkan ke PRD.

### Fase 1 — Schema dan dokumentasi (2–4 hari) — ✅ selesai

- Tambah enum dan 5 tabel inti.
- Migration Drizzle, index, constraint.
- Update `database-concept.md`, `prd.md`, `implementation-status.md`.
- Seed kategori asesmen dan skema bobot default (idempotent).

### Fase 2 — Backend (4–6 hari) — ✅ selesai

- `lib/validators/grading.ts`.
- `lib/grading/calculate.ts`.
- `data-access/grading.ts`.
- Permission matrix dan ownership check.
- Server Actions: CRUD asesmen, bulk upsert nilai, hitung nilai akhir, finalisasi, lock/unlock.
- Audit untuk aksi kritis.
- Verifikasi rumus via smoke test; unit test otomatis menyusul.

### Fase 3 — UI input (5–7 hari) — ✅ selesai

- Halaman daftar nilai dan progres.
- Form asesmen.
- Grid input nilai.
- Form skema bobot.
- Master kategori.

### Fase 4 — Rapor dan rekap (4–6 hari) — ✅ sebagian

- Perhitungan nilai akhir dan komponen.
- Snapshot `final_grades`.
- Rekap per kelas-mapel + finalisasi/lock/unlock.
- Halaman rapor siswa/kelas, predikat/deskripsi, dan export rapor belum dibuat.

### Fase 5 — Lanjutan (opsional)

- Penilaian per TP.
- P5, PKL, UKK.
- Ranking dan analitik tren.
- Integrasi nilai ke promosi/kelulusan.
- Akses siswa/orang tua.

### Fase 6 — Hardening

- Load test dengan data pilot.
- Review index dan query plan.
- Monitoring storage dan compute.
- Dokumentasi pengguna dan pelatihan guru.

---

## 9. Pengujian dan Verifikasi

### Unit test

- Rumus nilai kategori dan nilai akhir.
- Normalisasi bobot saat ada kategori kosong.
- Pembulatan.
- Remedial.
- Predikat.
- Otorisasi guru vs Waka vs Admin.
- Validasi nilai di luar rentang.

### Integration test

- Bulk upsert nilai dalam transaksi.
- Finalisasi dan lock.
- Unlock dengan audit.
- Validasi siswa harus terdaftar di kelas.
- Import Excel dengan baris invalid.

### End-to-end

- Guru membuat asesmen, mengisi nilai, submit.
- Waka memfinalisasi dan mengunci rapor.
- Siswa muncul di rapor kelas.
- Guru lain tidak bisa mengubah nilai.
- Export Excel sesuai filter.

### Load test

- 1.500 siswa, 15 mapel, 10 asesmen/semester.
- Ukur waktu query grid, rekap, dan finalisasi.
- Ukur pertumbuhan storage setelah satu semester.

---

## 10. Risiko dan Mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Bobot berubah setelah nilai diisi | Rapor berubah / tidak konsisten | Snapshot `final_grades`, lock, audit |
| Guru telat mengisi | Rapor terlambat | Progres input, reminder, batas waktu submit |
| Nilai ganda | Data kotor | Unique constraint, validasi server |
| Guru mengubah nilai siswa lain | Kebocoran / kecurangan | Ownership check di setiap action |
| Storage penuh | Write diblokir | Monitoring, audit terbatas, tanpa file di DB |
| Istilah sekolah berbeda | Kebingungan | Kategori dapat dikonfigurasi |
| P5/PKL/UKK dipaksa masuk model mapel | Model kacau | Tabel terpisah, fase lanjutan |
| Data lama tidak konsisten | Migrasi salah | Impor sebagai snapshot nilai akhir, validasi ketat |
| Query rekap lambat | UI tidak responsif | Index, pagination, agregasi di SQL |

---

## 11. Checklist Rapat dengan Sekolah

Centang setelah keputusan diambil.

- [ ] Cakupan nilai: mapel saja atau sampai TP
- [ ] Daftar komponen yang dinilai
- [ ] Bobot per komponen dan per mapel/jurusan
- [ ] Apakah formatif masuk nilai akhir
- [ ] KKTP/KKM per mapel
- [ ] Kebijakan remedial dan nilai maksimum remedial
- [ ] Pembulatan dan predikat
- [ ] Format rapor: angka, predikat, deskripsi, kehadiran, catatan wali kelas
- [ ] Ranking: perlu atau tidak
- [ ] Cakupan P5, PKL, UKK
- [ ] Siapa yang membuat asesmen
- [ ] Siapa yang memfinalisasi dan mengunci
- [ ] Siapa yang boleh unlock dan bagaimana auditnya
- [ ] Akses wali kelas
- [ ] Akses siswa/orang tua
- [ ] Format data lama dan PIC migrasi
- [ ] Kebijakan ASAT dan kaitannya dengan kenaikan/kelulusan
- [ ] Kelas/mapel pilot
- [ ] Target waktu rollout
- [ ] Kebutuhan pelatihan guru

---

## 12. Asumsi dan Catatan Teknis

- Target sekolah tetap single-tenant: 1.500 siswa, 80 guru, 60 kelas.
- Data nilai mengikuti tahun ajaran dan semester; satu siswa satu kelas per tahun.
- Guru pengampu divalidasi melalui `schedules` (class + subject + semester).
- Wali kelas memakai `classes.homeroom_teacher_id`, bukan role baru.
- Semua mutasi memakai Server Action + Zod + `assertPermission()`.
- Mutasi nilai massal dan finalisasi memakai transaksi `getDbPool()`.
- Nilai disimpan sebagai `numeric(5,2)` agar mendukung desimal; jika sekolah hanya memakai bilangan bulat, `smallint` dapat menghemat sedikit storage.
- `final_grades` adalah snapshot; nilai sumber tetap di `grade_entries`.
- P5, PKL, dan UKK tidak dimasukkan ke tabel nilai mapel.

---

## 13. Keputusan yang Diharapkan

Setelah diskusi, dokumen ini diharapkan menghasilkan keputusan eksplisit untuk:

1. Cakupan fase 1.
2. Skema bobot dan formula nilai akhir.
3. Alur input, finalisasi, dan lock.
4. Format rapor.
5. Cakupan P5/PKL/UKK.
6. Hak akses.
7. Rencana pilot dan rollout.

Setelah itu, keputusan dipindahkan ke dokumen source of truth dan implementasi dimulai dari Fase 1.
