# Product Requirements Document (PRD) — SiJAR

| Field | Value |
|---|---|
| Versi | 1.5 |
| Status | Aktif — menjadi acuan implementasi |
| Tanggal | 2026-11-30 |
| Nama produk | SiJAR — Sistem Informasi Akademik Sekolah |
| Target pengguna | Satu sekolah (single-tenant), 1.500 siswa / 80 guru / 60 kelas |
| Tech stack | Next.js 16 (App Router), React 19, Tailwind CSS 4, Auth.js v5, Drizzle ORM, Neon PostgreSQL |

---

## 1. Ringkasan Eksekutif

SiJAR adalah sistem informasi akademik sekolah yang menyatukan jurnal mengajar, jadwal, absensi siswa, penilaian, kurikulum dan generator jadwal, kalender akademik, serta kenaikan kelas. Nilai utamanya adalah **single input, multi output**: guru mengisi satu jurnal per pertemuan, dan sistem otomatis menyimpan riwayat mengajar, mencatat siswa tidak hadir, serta menyajikan data monitoring untuk Waka Kurikulum dan Admin. Modul penilaian melengkapi data tersebut menjadi nilai akhir yang siap dijadikan dasar rapor.

Versi 1.3 menambahkan modul penilaian siswa: asesmen formatif dan sumatif, skema bobot per semester + mapel, perhitungan nilai akhir dari absensi/formatif/sumatif, finalisasi snapshot, serta lock/unlock dengan audit. Versi 1.4 memperluas branding produk menjadi **SiJAR — Sistem Informasi Akademik Sekolah** agar mencakup seluruh modul yang telah tersedia.

Aplikasi dirancang untuk berjalan di stack gratis pada tahap pilot: Vercel Hobby + Neon Free. Jalur upgrade ke paket berbayar didokumentasikan, tetapi bukan bagian dari v1.

---

## 2. Masalah yang Diselesaikan

1. **Duplikasi pencatatan** — jurnal dan absensi ditulis di tempat terpisah sehingga sering tidak sinkron.
2. **Tidak ada visibilitas real-time** — Waka Kurikulum tidak tahu slot mana yang benar-benar diisi jurnalnya.
3. **Absensi tidak granular per mapel** — absensi harian tidak cukup untuk menelusuri alpa pada mapel tertentu.
4. **Riwayat naik kelas hilang** — kelas siswa disimpan sebagai satu kolom yang ditimpa tiap tahun.
5. **Proses naik kelas manual dan rawan** — tidak ada pratinjau, audit, atau rollback.

---

## 3. Tujuan dan Metrik

### Tujuan produk

- **G1** Guru dapat mengisi jurnal + absensi dalam < 2 menit per pertemuan.
- **G2** Waka Kurikulum melihat coverage jurnal harian tanpa bertanya manual.
- **G3** Riwayat absensi per siswa/mapel dapat ditelusuri lintas tahun ajaran.
- **G4** Naik kelas dilakukan sekali setahun secara atomik dan auditable.

### Metrik pasca-pilot (3 bulan)

| Metrik | Target |
|---|---|
| Slot jadwal yang diisi jurnal per minggu | ≥ 90% |
| Rata-rata waktu isi jurnal per pertemuan | ≤ 2 menit |
| Error rate transaksi jurnal + absensi | < 0,5% |
| Keluhan duplikasi data per bulan | 0 |

---

## 4. Non-Tujuan v1

- Aplikasi mobile native (Android/iOS). Cukup responsive/PWA-ready.
- Notifikasi WhatsApp/SMS otomatis ke orang tua.
- Modul keuangan, PPDB, inventaris, e-learning.
- P5, PKL, UKK, ranking, akses nilai untuk siswa/orang tua, dan integrasi nilai ke promosi (fase lanjutan).
- Multi-sekolah (multi-tenant).
- Integrasi Dapodik.
- Import CSV guru (P1; import Excel siswa sudah tersedia).
- Override status promosi per siswa melalui UI (P1; backend mendukung status per enrollment).
- Edit jurnal dengan batas waktu 7 hari (P1; v1 mengizinkan guru pemilik/Admin tanpa batas).

---

## 5. Persona dan Peran

| Peran | Deskripsi | Akses utama |
|---|---|---|
| **ADMIN** | Operator sekolah/TU | Semua modul, master data, eksekusi dan pembatalan promosi, audit |
| **WAKA_KURIKULUM** | Penanggung jawab jadwal dan monitoring KBM; bisa juga mengajar | Kelola jadwal, monitoring jurnal, rekap, persiapan promosi |
| **GURU** | Pengguna utama | Jadwal dan jurnal miliknya, absensi kelas yang diajar, rekap kelas yang diajar |

**Multi-role:** satu user dapat memiliki beberapa role melalui `user_roles`. Waka yang mengajar harus memiliki `WAKA_KURIKULUM` + `GURU`. Permission dihitung sebagai gabungan semua role.

**Catatan implementasi:** role guru ditentukan oleh role `GURU`, bukan semata-mata adanya `teacher_profiles`. Seed dan CRUD guru selalu membuat keduanya.

---

## 6. User Stories dan Acceptance Criteria

### US-01 Login dan Session

**Sebagai** pengguna, **saya ingin** login dengan email dan password **agar** dapat mengakses aplikasi sesuai peran.

- Login gagal menampilkan pesan generik: “Email atau password salah.”
- Session JWT bertahan 7 hari dan disimpan pada cookie httpOnly.
- Setelah login, pengguna diarahkan ke `/dashboard`.
- Pengguna dapat mengubah password sendiri melalui menu akun dengan memverifikasi password saat ini; password baru minimal 8 karakter dan harus berbeda dari password lama.
- Logout menghapus cookie session.
- User nonaktif (`is_active = false`) atau soft-deleted tidak bisa login.

### US-02 Guru Melihat Jadwal Hari Ini

**Sebagai** guru, **saya ingin** melihat jadwal mengajar hari ini **agar** tahu kelas mana yang harus diisi jurnalnya.

- Menampilkan jam, mapel, kelas, dan status `Belum diisi` / `Sudah diisi`.
- Hanya jadwal milik guru yang login.
- Hanya jadwal pada semester aktif.
- Hari mengikuti zona waktu Asia/Jakarta.
- Jika tidak ada jadwal, tampil empty state.

### US-02b Guru Melihat Jadwal Mingguan dalam Kalender

**Sebagai** guru, **saya ingin** melihat jadwal mengajar mingguan dalam tampilan kalender **agar** jam mengajar, istirahat, dan waktu sholat mudah dibaca dari ponsel.

- `/jadwal` dapat diakses semua role; guru hanya melihat jadwal miliknya.
- Tampilan kalender menampilkan satu baris per hari; setiap hari memakai susunan jam, istirahat, dan waktu sholatnya sendiri.
- Desktop/tablet menampilkan semua hari aktif sebagai baris; mobile menampilkan tab hari.
- Slot istirahat dan sholat diberi warna berbeda dan tidak dihitung sebagai jam mengajar.
- Jika susunan jam belum diatur pada suatu hari, tampil pesan pada hari tersebut dan ajakan mengatur jam.
- Kalender mengikuti filter semester; Admin/Waka dapat memfilter guru, kelas, dan hari aktif.

### US-03 Guru Mengisi Jurnal dan Absensi

**Sebagai** guru, **saya ingin** mengisi jurnal dan menandai siswa tidak hadir dalam satu form **agar** tidak perlu input dua kali.

- Field: materi (wajib), aktivitas (wajib), catatan (opsional).
- Semua siswa default `HADIR`; guru hanya mengubah yang tidak hadir.
- Status tidak hadir: `SAKIT`, `IZIN`, `ALPA`, `DISPENSASI`.
- Jurnal + absensi disimpan dalam **satu transaksi**.
- Hanya baris tidak hadir yang disimpan ke `attendance_records`.
- Jurnal ganda untuk `(schedule_id, date)` ditolak, kecuali sedang mengedit jurnal yang sama.
- Guru tidak bisa mengisi jurnal jadwal guru lain.
- Setelah simpan, pengguna diarahkan ke detail jurnal.
- Edit jurnal hanya oleh guru pemilik jurnal atau Admin.

### US-04 Waka Mengelola Jadwal

**Sebagai** Waka Kurikulum, **saya ingin** membuat jadwal per semester **agar** guru punya acuan mengajar.

- Jadwal terikat ke semester, kelas, mapel, guru, hari, dan rentang jam pelajaran.
- Admin/Waka mengatur hari aktif per semester (default Senin–Jumat; Sabtu/Minggu dapat diaktifkan).
- Admin/Waka mengatur susunan jam per hari: jam pelajaran, istirahat, dan waktu sholat/ibadah; tiap entri memiliki jam mulai dan selesai.
- Jam pelajaran memiliki nomor urut yang dipakai `period_start`/`period_end` pada jadwal dan harus tersedia pada hari tersebut.
- Sistem menolak bentrok guru pada semester, hari, dan jam yang overlap.
- Sistem menolak bentrok kelas pada semester, hari, dan jam yang overlap.
- Jadwal manual hanya boleh dibuat pada hari aktif.
- Hari yang sudah memiliki jadwal tidak dapat dinonaktifkan.
- Jadwal ditampilkan dalam kalender baris per hari yang menyertakan istirahat dan waktu sholat tiap hari.
- Jadwal yang sudah memiliki jurnal tidak boleh dihapus.
- Admin/Waka dapat mengosongkan seluruh jadwal aktif suatu semester sekaligus melalui tombol **Kosongkan Jadwal** (transaksi + audit `schedule.delete_all`) untuk generate ulang; operasi ditolak seluruhnya jika ada jadwal ber-jurnal.
- Perubahan guru pada slot ber-jurnal diperbolehkan, karena `journals.teacher_id` adalah snapshot.
- Admin/Waka mengedit jadwal melalui workspace interaktif per kelas/guru: pindah blok, tukar blok berdurasi sama, ubah JP/ruang/mapel/guru/kelas, pecah/gabung blok, hapus, dan tambah dari slot kosong. Perubahan ditahan sebagai staged changes dengan Undo/Redo, lalu disimpan batch dalam satu transaksi dengan validasi bentrok/mapping/hari/jam.
- Workspace menampilkan analitik live: coverage per kelas, slot kosong, guru overload, JP target vs aktual, dan pola sesi target Global/Override vs pola aktual; temuan dapat diklik untuk fokus ke kelas/guru.
- Setelah commit hasil generate, pengguna diarahkan ke halaman `/jadwal` editor untuk penyempurnaan manual.

### US-04b Waka Menyusun Kurikulum dan Generate Jadwal

**Sebagai** Waka Kurikulum, **saya ingin** menentukan JP mapel per kelas, membagi JP ke guru, lalu membuat jadwal otomatis **agar** penyusunan jadwal lebih cepat dan konsisten.

- Halaman `/kurikulum`: pilih tahun ajaran dan kelas; atur `weekly_periods` per mapel serta pembagian JP per guru pengampu (`teaching_assignments`). Pembagian sesi memakai katalog **Pola Sesi Global** (`session_patterns`) per JP guru pada satu assignment kelas-mapel: satu JP dapat memiliki beberapa opsi pola, mis. 6 JP → `3+3`, `4+2`, `2+2+2`. Saat generate, sistem memilih salah satu pola yang feasible; total pola selalu sama dengan JP guru. `teaching_assignments.session_sizes` dipertahankan sebagai override manual opsional; kosong berarti mengikuti pola global.
- Total JP guru harus sama dengan JP mapel; guru harus terpetakan ke mapel. Override sesi bila diisi harus berisi bilangan bulat 1–40 dan totalnya sama dengan JP guru. Jika JP belum memiliki pola global dan tidak ada override, generator memakai fallback fleksibel. Jika JP sudah memiliki pola tetapi tidak ada pola yang feasible, readiness menampilkan error dan generate ditolak.
- Total JP efektif (hasil pembagian JP ke guru) tiap kelas harus sama dengan kapasitas minggu yang diturunkan dari slot `LESSON` di `/jadwal/jam`. Generate ditolak bila total JP kelas kurang atau melebihi kapasitas, atau beban guru melebihi kapasitas; readiness menampilkan error dan tombol pratinjau nonaktif.
- Halaman `/jadwal/generate`: readiness (hari aktif, jam, kurikulum, mapping, kapasitas), opsi batas JP berurutan (fallback untuk guru tanpa daftar sesi), batas waktu solver CP-SAT, pratinjau `DRAFT`, commit/cancel, dan riwayat run.
- Draft tidak mengubah jadwal sampai commit; commit memvalidasi ulang konflik, mapping, dan **coverage penuh** (menolak bila ada jam kosong).
- Riwayat run berstatus `DRAFT`/`CANCELLED` dapat dihapus permanen; run `COMMITTED` dilindungi.
- Generate ditolak bila tidak seluruh slot dapat diisi; draft dengan slot kosong tidak disimpan dan tidak dapat di-commit. Pesan error terakhir disimpan per semester dan tetap ditampilkan di halaman generate sampai generate berikutnya berhasil.

### US-05 Monitoring Jurnal

**Sebagai** Waka/Admin, **saya ingin** melihat coverage jurnal hari ini **agar** bisa menindaklanjuti guru yang belum mengisi.

- Ringkasan: total slot hari ini, sudah diisi, belum diisi, persentase coverage.
- Daftar slot yang belum diisi beserta guru, mapel, kelas, dan jam.
- Filter kelas, mapel, dan guru.
- Bisa memilih tanggal monitoring.
- Jika tanggal monitoring adalah hari libur yang mengecualikan jurnal, tampilkan state libur, coverage `N/A`, dan sembunyikan daftar "belum diisi".
- Admin/Waka dapat menandai tanggal monitoring sebagai libur dengan aksi cepat; peringatan jumlah jurnal existing ditampilkan dan jurnal tidak dihapus.

### US-05b Menandai Hari Libur Akademik

**Sebagai** Admin/Waka, **saya ingin** mengelola hari libur, ujian, dan kegiatan akademik berbasis rentang tanggal **agar** monitoring tidak menghitung slot kosong pada hari tersebut.

- Halaman `/kalender-akademik`: daftar event per semester dengan filter bulan dan CRUD.
- Rentang tanggal wajib di dalam semester dan tidak overlap dengan event lain.
- Libur sehari memakai `start_date = end_date`.
- `affects_journal = true` mengecualikan monitoring; jurnal existing tetap tersimpan dan masuk rekap absensi.
- Input retroaktif diizinkan.

### US-06 Rekap Absensi

**Sebagai** Waka/Admin/Guru, **saya ingin** melihat rekap ketidakhadiran **agar** bisa dianalisis.

- Filter: rentang tanggal, kelas, mapel.
- Kolom: siswa, NISN, kelas, sakit, izin, alpa, dispensasi, total tidak hadir.
- Guru hanya melihat kelas/mapel yang diajar.
- Export Excel (`.xlsx`) mengikuti filter yang sama, berisi ringkasan, rekap per kelas, rekap per mapel, rekap kelas–mapel, detail siswa, rekap siswa–mapel, dan persentase kehadiran/ketidakhadiran.

### US-07 Naik Kelas

**Sebagai** Admin, **saya ingin** memproses naik kelas massal **agar** siswa otomatis terdaftar di kelas tahun ajaran baru.

- Pilih tahun ajaran asal dan tujuan.
- Mapping kelas diturunkan dari `class_promotion_rules`; jika belum ada, sistem membuat mapping default berdasarkan `grade_level`:
  - kelas dengan grade < 12 → `PROMOTE` ke kelas tujuan dengan grade + 1 dan section yang sama bila tersedia;
  - kelas grade 12 → `GRADUATE`.
- Pratinjau menampilkan jumlah siswa per kelas dan ringkasan aksi.
- Commit atomik: membuat `promotion_batches` berstatus `COMMITTED`, membuat enrollment baru, dan menandai enrollment asal `COMPLETED`/`GRADUATED`.
- Batch dapat dibatalkan selama tahun ajaran tujuan belum aktif.
- Tidak boleh commit jika tahun tujuan sudah aktif.
- Enrollment asal tidak dihapus.
- Semua commit/cancel dicatat di `audit_logs`.
- Hanya Admin dapat commit/cancel promosi.

### US-08 Master Data

**Sebagai** Admin, **saya ingin** CRUD tahun ajaran, semester, jurusan, kelas, mapel, guru, siswa, dan enrollment **agar** data dasar siap sebelum operasional.

- **Nonaktifkan** mengubah `is_active = false` tanpa menghapus data; baris nonaktif tetap tampil pada filter Nonaktif dan dapat diaktifkan kembali.
- **Hapus** adalah hard delete dan hanya dijalankan bila data belum dipakai. Jika masih punya relasi, server menolak dengan pesan yang menyarankan Nonaktifkan.
- Hapus permanen tersedia untuk tahun ajaran, semester, jurusan, kelas, mapel, guru, siswa, kategori nilai, dan skema nilai dengan guard relasi masing-masing.
- Jurnal, absensi, dan nilai final tidak boleh dihapus permanen; koreksi dilakukan lewat edit/void terkontrol.
- Soft delete (`deleted_at`) tetap dipakai untuk jadwal dan arsip transaksi; data yang di-soft-delete tidak ditampilkan pada daftar operasional.
- Menonaktifkan guru/siswa mengubah `is_active` tanpa soft delete agar tetap dapat ditemukan lewat filter Nonaktif.
- Setiap aktivasi, nonaktivasi, dan hapus permanen dicatat di `audit_logs`.
- Master siswa mendukung aksi massal untuk mengaktifkan atau menonaktifkan beberapa siswa pada halaman aktif.
- Admin dapat mereset password akun guru ke `test1234` dari daftar guru; aksi dikonfirmasi dan dicatat di audit log.
- Master data yang sudah direferensikan tidak di-hard-delete.
- Semua daftar master mendukung pencarian server-side, filter, sorting, pagination, dan pilihan jumlah baris per halaman.
- Validasi unik: nama tahun ajaran, kode jurusan, kode mapel, NISN, NIP, email user, dan kombinasi kelas.
- Hanya satu tahun ajaran aktif dan hanya satu semester aktif pada satu waktu.
- Guru = `users` + role `GURU` + `teacher_profiles`.

### US-09 Audit Log

**Sebagai** Admin/Waka, **saya ingin** melihat log aksi kritis **agar** perubahan penting dapat ditelusuri.

- Mencatat minimal: create/update/delete jadwal, commit/cancel promosi, perubahan status tahun ajaran.
- Menampilkan waktu, aktor, action, entity, dan payload ringkas.
- Waka hanya read-only.

### US-10 Penilaian Siswa

**Sebagai** Guru, **saya ingin** mencatat asesmen formatif dan sumatif serta mengisi nilai siswa **agar** nilai rapor dapat dihitung otomatis dari komponen absensi, formatif, dan sumatif.

- Asesmen memilih mode `FORMATIF` atau `SUMATIF`, lalu kategori yang sesuai mode tersebut (Tugas, Kuis, Ulangan Harian, ASTS, ASAT, dll), judul, tanggal, nilai maksimum, dan bobot internal opsional.
- Kategori asesmen wajib memiliki mode `FORMATIF` atau `SUMATIF`; nama sama boleh dipakai sekali per mode. Dropdown kategori difilter sesuai mode asesmen dan server menolak kombinasi yang tidak cocok.
- Nilai siswa disimpan per asesmen; asesmen terikat ke semester + kelas + mapel, sehingga tahun ajaran diturunkan dari semester.
- Guru hanya dapat mengelola kelas-mapel yang ada di jadwalnya. Admin dapat mengelola semua; Waka dapat membaca semua dan memfinalisasi.
- Skema bobot diatur per semester + mapel: absensi, formatif, sumatif; total 100%. Kebijakan absensi `ALPA_ONLY` (default) atau `ALL_ABSENCES`.
- Formatif dan sumatif sama-sama masuk nilai akhir. Nilai asesmen dinormalisasi ke 0–100 berdasarkan `max_score`.
- Finalisasi diblokir jika ada komponen berbobot atau siswa yang belum lengkap.
- Finalisasi menyimpan snapshot `final_grades`; lock mencegah perubahan; unlock hanya Admin dengan alasan dan audit.
- Setelah nilai difinalisasi, guru pengampu dan wali kelas dapat mengunduh daftar nilai akhir per kelas-mapel dalam format `.xlsx`. Unduhan hanya tersedia untuk status `FINAL`/`LOCKED` dan memakai snapshot `final_grades`.

**Sebagai** Waka Kurikulum, **saya ingin** mengatur skema penilaian dan memfinalisasi nilai **agar** kebijakan penilaian sekolah konsisten dan rapor tidak berubah diam-diam.

- Kategori asesmen dan skema bobot dapat dikelola.
- Waka dapat melihat semua kelas-mapel dan memfinalisasi/mengunci.
- Perubahan skema setelah finalisasi tidak mengubah snapshot final tanpa unlock.
- Guru, wali kelas, Waka, dan Admin dapat mengunduh nilai akhir yang sudah final sebagai dasar penulisan rapor.

---

## 7. Functional Requirements

Prioritas: **P0** wajib v1, **P1** nice-to-have, **P2** roadmap.

### FR-01 Auth dan RBAC — P0

- Email/password dengan bcrypt (cost 10).
- Auth.js v5 Credentials provider, JWT session 7 hari, cookie httpOnly.
- Multi-role via `user_roles`.
- Pengguna dapat mengganti password default akun sendiri (verifikasi password lama, password baru minimal 8 karakter, tercatat di audit log).
- `assertPermission(permission)` di data access layer dan setiap server action.
- Session diperbarui dari DB pada saat login; user nonaktif ditolak.

### FR-02 Master Data — P0

- CRUD tahun ajaran + aktivasi (hanya satu aktif).
- CRUD semester + aktivasi.
- CRUD jurusan, kelas, mapel, guru, siswa.
- Enrollment manual satuan dan massal (checklist siswa per kelas), termasuk ubah kelas/status, pindah kelas massal, dan ubah status massal pada tahun ajaran yang sama. Enrollment massal melewati siswa yang sudah terdaftar dan melaporkan jumlahnya.
- Mapping guru–mapel dapat ditambahkan massal (satu guru, banyak mapel) dengan melewati mapping yang sudah ada.
- Enrollment melalui promosi untuk kenaikan tahun ajaran.
- Semua tabel master memiliki `created_at`, `updated_at`, `deleted_at` bila relevan.
- Aksi Nonaktifkan bersifat reversibel; aksi Hapus permanen memakai guard relasi dan audit.

### FR-03 Jadwal — P0

- CRUD jadwal per semester.
- Validasi bentrok guru dan kelas dengan overlap periode.
- Hari aktif per semester (`semester_days`): 7 baris, default Senin–Jumat; menonaktifkan hari berjadwal ditolak.
- CRUD susunan jam per hari dengan jenis `LESSON`, `BREAK`, atau `PRAYER`; mendukung istirahat dan waktu sholat.
- Seed contoh susunan jam memuat jam pelajaran, istirahat, dan sholat dzuhur; dapat disalin dari hari lain.
- Tampilan kalender baris per hari (tab hari di mobile) untuk guru; Admin/Waka memakai editor jadwal interaktif (grid mingguan, inspector, pindah/tukar/ubah JP/pecah/gabung/hapus/tambah, staged changes + simpan batch, Undo/Redo, panel Perlu Perhatian).
- Filter guru/kelas/mapel/hari + pencarian untuk Admin/Waka; guru hanya melihat jadwal sendiri.
- Tampilan daftar tetap tersedia di bawah editor sebagai daftar audit dengan sorting, grouping per hari, dan pagination server-side.
- Nomor jam pada jadwal harus ada pada susunan jam `LESSON` di hari yang sama; hari harus aktif dan memiliki jam pelajaran.
- Copy jadwal dan susunan jam dari semester sebelumnya — P1 (diimplementasikan).
  - Sumber dipilih dari semester yang lebih awal; default semester terdekat.
  - Susunan jam disalin hanya jika semester tujuan belum memiliki susunan jam.
  - Kelas tujuan dipetakan mengikuti aturan promosi atau kenaikan tingkat (X → XI); kelas tanpa padanan dilewati.
  - Jadwal dengan guru-mapel tidak terpetakan, nomor jam tidak tersedia, atau bentrok dengan jadwal tujuan dilewati dan dilaporkan.
  - Penyalinan memakai satu transaksi dan dicatat di audit log.
- Susunan jam berbeda per hari didukung (mis. Jumat lebih pendek). Pola per pekan (mis. pekan ujian) — P2.

### FR-04 Jurnal dan Absensi — P0

- Form jurnal per slot jadwal dan tanggal.
- Absensi exception-based.
- Transaksi atomik.
- Unique `(schedule_id, date)`.
- Riwayat jurnal per guru dan monitoring semua jurnal.
- Riwayat mendukung pencarian materi/aktivitas/guru/mapel/kelas, filter semester/tanggal/guru/kelas/mapel, sorting, grouping per tanggal, dan pagination server-side.
- Detail jurnal menampilkan daftar hadir dan tidak hadir.
- Window edit 7 hari — P1.

### FR-05 Naik Kelas — P0

- Mapping `class_promotion_rules`.
- Pratinjau (dry-run) sebelum commit.
- Commit atomik + audit batch.
- Cancel batch jika tahun tujuan belum aktif.
- Export hasil promosi — P1.

### FR-06 Rekap dan Laporan — P0

- Rekap absensi per siswa/kelas/mapel/periode.
- Ringkasan rekap per kelas, pencarian siswa, sorting, dan pagination server-side.
- Rekap jurnal per guru/periode.
- Export Excel (`.xlsx`) rekap absensi mengikuti seluruh filter aktif, dengan sheet ringkasan, per kelas, per mapel, kelas–mapel, detail siswa, siswa–mapel (termasuk pencarian), dan metodologi.
- Metrik analitik: sesi/jurnal, siswa-sesi potensial, tingkat kehadiran, tingkat ketidakhadiran, persentase per status, dan tingkat risiko siswa/kelas.
- Dashboard monitoring coverage harian.

### FR-07 Audit Log — P1 (diimplementasikan untuk aksi kritis)

- Jadwal, promosi, dan aktivasi tahun ajaran.
- Filter aktor/aksi/entitas/tanggal, pencarian, sorting, dan pagination server-side.

### FR-08 Import Excel Siswa — P1 (diimplementasikan)

- Admin dapat mengunduh template `.xlsx` dan mengunggahnya kembali dari halaman `/admin/siswa`.
- Kolom template: NISN, Nama Lengkap, Jenis Kelamin (L/P), Tanggal Lahir (opsional, `YYYY-MM-DD`), dan Kelas (opsional).
- Template mengikuti tahun ajaran yang dipilih pada filter; sheet **Kelas** memuat daftar kelas yang valid.
- Jika kolom Kelas diisi, import sekaligus membuat enrollment pada tahun ajaran tersebut dalam transaksi yang sama. Nama kelas harus cocok dengan kelas yang tersedia.
- Siswa dengan NISN yang sudah terdaftar tidak dibuat ulang, tetapi tetap dapat di-enroll bila kolom Kelas diisi dan belum punya enrollment pada tahun ajaran itu.
- Validasi seluruh baris sebelum insert; file dengan baris bermasalah ditolak dengan laporan nomor baris.
- NISN duplikat di dalam file dianggap error.
- Maksimal 5000 baris dan 5 MB per file. Import siswa dan enrollment dicatat di audit log.

### FR-09 Notifikasi In-App — P2

- Banner jadwal belum diisi sudah ditampilkan sebagai bagian dashboard guru.

### FR-10 Kurikulum Kelas dan Generator Jadwal — P0 (diimplementasikan)

- `class_subjects` menyimpan JP mingguan (`weekly_periods`) per kelas per mapel; `teaching_assignments` membagi JP ke guru dan menyimpan override ukuran sesi (`session_sizes`, opsional); `session_patterns` menyimpan opsi pola sesi global per JP guru.
- Invariant: total JP guru = JP mapel; guru harus terpetakan di `teacher_subjects`; `session_sizes` (override) bila diisi harus berisi bilangan bulat 1–40 dan totalnya sama dengan `teaching_assignments.weekly_periods`; setiap baris `session_patterns` memiliki `SUM(sizes) = weekly_periods`.
- Admin/Waka dapat mengunduh template `.xlsx` dan mengimpor JP mapel semua kelas sekaligus dari `/kurikulum` untuk tahun ajaran terpilih. Baris duplikat kelas+mapel dijumlahkan, mapel dicocokkan berdasarkan kode yang sudah ada (tidak membuat mapel baru), dan seluruh file ditolak bila ada baris tidak valid. Import bersifat idempotent: entri baru dibuat, JP entri lama diperbarui selama tidak lebih kecil dari total JP guru. Pembagian sesi per guru diatur setelah import.
- Readiness generator: hari aktif punya jam, kurikulum tersedia, mapping lengkap, dan total JP efektif tiap kelas **sama dengan** kapasitas minggu (jumlah slot `LESSON` di `/jadwal/jam`). Kekurangan maupun kelebihan kapasitas kelas, beban guru melebihi kapasitas, JP mapel yang belum sepenuhnya dibagi ke guru, override sesi yang tidak sama dengan JP guru, dan JP yang memiliki pola global tetapi tidak ada opsi yang muat dalam jam berurutan bersifat error sehingga generate ditolak. JP tanpa pola global dan tanpa override dijadwalkan fleksibel dan menampilkan warning informasi.
- Generator memecah kebutuhan JP menjadi blok pertemuan berdasarkan opsi pola global (`session_patterns`) atau override `session_sizes`; bila tidak ada keduanya, fallback fleksibel dengan batas JP berurutan. Untuk assignment berpola, tiap ukuran sesi diperlakukan **strict** sebagai blok kontigu dalam satu hari, sesi dari assignment yang sama **wajib berada di hari berbeda** (satu hari maksimal satu sesi), dan generator memilih salah satu opsi pola yang feasible. Pola/opsi hanya feasible bila jumlah sesinya tidak melebihi hari aktif dan setiap sesi muat dalam jam berurutan pada hari berbeda; jika semua opsi tidak feasible, readiness menampilkan error. Urutan `sort_order` pola menjadi preferensi lunak. Jika hasil greedy masih menyisakan slot kosong, generator menjalankan CP-SAT (Google OR-Tools via `or-tools-wasm`) dengan tiap slot kelas terisi sebagai hard constraint, model sesi eksak beserta pemilihan opsi pola, hard constraint beda hari per assignment, serta objective urutan pola. Generate hanya berhasil bila seluruh slot `LESSON` per hari terisi; jika solver `INFEASIBLE`/`UNKNOWN`, generate ditolak dengan status solver dan alasan yang dibedakan (termasuk hasil diagnosa relaksasi sesi). Pola yang dipilih ditampilkan pada pratinjau draft dan dicatat pada audit `schedule.run.create`.
- Kapasitas mengikuti susunan jam di `/jadwal/jam`: jika suatu hari memiliki 8 slot `LESSON`, hari itu diisi penuh 8 JP, bukan angka tetap.
- Pratinjau disimpan sebagai `schedule_runs` `DRAFT`; commit memvalidasi ulang, memastikan coverage penuh, dan mencatat audit; cancel hanya mengubah status; run `DRAFT`/`CANCELLED` dapat dihapus dengan audit, run `COMMITTED` dilindungi.
- Opsi `timeLimitSeconds` membatasi waktu CP-SAT (default 20 detik) agar hemat kuota serverless; opsi ini hanya dipakai saat fallback diperlukan.

### FR-11 Kalender Akademik dan Hari Libur — P0 (diimplementasikan)

- `semester_calendar_events` berbasis rentang tanggal dan jenis (`HOLIDAY`, `EXAM`, `EVENT`, `OTHER`).
- Validasi: rentang di dalam semester, tidak overlap; retroaktif diizinkan.
- Dashboard dan monitoring jurnal menampilkan state libur bila `affects_journal = true`; coverage tidak dihitung.
- Jurnal existing pada hari libur tetap tersimpan dan dihitung pada rekap absensi.

### FR-12 Penilaian Siswa — P0 (diimplementasikan)

- `assessment_categories` untuk kategori asesmen yang dapat dikelola (Tugas, Kuis, Ulangan Harian, ASTS, ASAT, dll). Setiap kategori wajib bermode `FORMATIF`/`SUMATIF`; unique `(nama, mode)`. Mode kategori tidak boleh diubah jika sudah dipakai asesmen.
- `grading_schemes` per semester + mapel: bobot absensi, formatif, sumatif (total 100%), kebijakan absensi, KKTP, pembulatan.
- `assessments` dengan mode `FORMATIF`/`SUMATIF`, kategori yang sesuai mode, judul, tanggal, nilai maksimum, bobot internal opsional.
- `grade_entries` per siswa per asesmen; validasi 0..`max_score`.
- Nilai formatif/sumatif = rata-rata berbobot asesmen; nilai asesmen dinormalisasi ke 0–100.
- Nilai absensi dari jurnal + absensi: `ALPA_ONLY` (default) hanya mengurangi alpa; `ALL_ABSENCES` mengurangi semua status tidak hadir.
- Finalisasi diblokir jika komponen berbobot belum lengkap; snapshot `final_grades` + `weights_snapshot`.
- Finalisasi/lock/unlock memakai transaksi dan audit; unlock hanya Admin.

### 7.1 Permission Matrix

| Permission | ADMIN | WAKA_KURIKULUM | GURU |
|---|---|---|---|
| `manage:master_data` | ✅ | ❌ | ❌ |
| `manage:jadwal` | ✅ | ✅ | ❌ |
| `manage:kurikulum` | ✅ | ✅ | ❌ |
| `manage:kalender_akademik` | ✅ | ✅ | ❌ |
| `manage:mapping_guru_mapel` | ✅ | ✅ | ❌ |
| `read:jadwal_own` | ✅ | ✅ | ✅ |
| `create:jurnal_own` | ✅ | ✅ (jika GURU) | ✅ |
| `read:jurnal_all` | ✅ | ✅ | ❌ |
| `create:absensi_own_jurnal` | ✅ | ✅ (jika GURU) | ✅ |
| `read:rekap_absensi` | ✅ | ✅ | ✅ (kelas diajar) |
| `manage:promotion_rules` | ✅ | ✅ | ❌ |
| `execute:promotion` | ✅ | ❌ | ❌ |
| `cancel:promotion_batch` | ✅ | ❌ | ❌ |
| `read:audit_log` | ✅ | ✅ (read-only) | ❌ |
| `read:nilai_own` | ✅ | ✅ | ✅ |
| `manage:nilai_own` | ✅ | ✅ (jika mengajar) | ✅ (kelas/mapel sendiri) |
| `read:nilai_all` | ✅ | ✅ | ❌ |
| `manage:assessment_categories` | ✅ | ✅ | ❌ |
| `manage:grading_scheme` | ✅ | ✅ | ❌ |
| `finalize:nilai` | ✅ | ✅ | ❌ |
| `read:rapor` | ✅ | ✅ | ✅ (kelas/mapel sendiri) |

**Aturan tambahan:** selain permission, server action wajib memeriksa kepemilikan resource (misalnya `journal.teacher_id === user.id`) untuk aksi “own”. Unduhan nilai akhir memakai `read:nilai_own` + pemeriksaan akses scope (guru pengampu, wali kelas, Admin, Waka) dan hanya mengizinkan snapshot `FINAL`/`LOCKED`.

---

## 8. Non-Functional Requirements

| Aspek | Target |
|---|---|
| Performa | TTFB halaman utama < 2 detik; query DB < 200 ms |
| Skalabilitas | 1.500 siswa, 80 guru, 60 kelas, ±50.000 jurnal/tahun; daftar data memakai pagination server-side (default 20, opsi 10/20/50/100) |
| Availability | 99% best effort pada Hobby tier |
| Keamanan | bcrypt, cookie httpOnly, CSRF bawaan Server Actions/Auth.js, otorisasi di DAL/action |
| Aksesibilitas | WCAG 2.1 AA untuk alur utama |
| Auditabilitas | Aksi kritis tercatat di `audit_logs` |
| Backup | Neon PITR sesuai tier + export Excel rekap |
| Zona waktu | Tanggal “hari ini” dihitung pada `Asia/Jakarta` |

---

## 9. Batasan Teknis dan Keputusan

- **Vercel Hobby** hanya untuk non-komersial. Upgrade wajib jika dikomersialkan.
- **Neon Free**: 1 GB storage, 100 CU-hours/bulan. Gunakan HTTP driver untuk query biasa dan Pool driver untuk transaksi.
- **Auth.js v5** Credentials, tanpa email verification.
- **Tanpa Redis/queue**. Semua proses sinkron; promosi memakai batch insert dalam satu transaksi.
- **Cache Components dimatikan** karena hampir semua halaman dashboard bergantung pada session dan data real-time. Halaman dashboard memakai dynamic rendering; caching dilakukan secara selektif bila diperlukan.
- **Form:** native `<form>` + Server Actions + `useActionState`; Zod menjadi single source of truth validasi. Tidak memakai react-hook-form pada v1.
- **UI primitives:** komponen lokal `components/ui` bergaya shadcn/ui, tanpa Radix pada v1.
- **Asumsi:** sekolah memiliki koneksi internet yang stabil.

---

## 10. Rencana Rilis

| Milestone | Isi | Status |
|---|---|---|
| **M0 Fondasi** | Setup stack, auth, RBAC, schema, app shell, seed | Selesai |
| **M1 Jadwal** | CRUD jadwal, susunan jam + istirahat/sholat, kalender responsif, validasi bentrok | Selesai |
| **M1a Hari aktif & jam per hari** | `semester_days`, jam per hari, kalender baris per hari, copy per hari | Selesai |
| **M1b Kurikulum & generator** | JP mapel per kelas, pembagian guru, readiness, engine, draft/commit | Selesai |
| **M1c Kalender akademik** | Event libur/ujian berbasis rentang, state libur monitoring | Selesai |
| **M2 Jurnal + Absensi** | Alur guru, transaksi atomik, monitoring, riwayat | Selesai |
| **M2a Penilaian** | Kategori, skema bobot, asesmen formatif/sumatif, grid nilai, finalisasi snapshot, lock/unlock | Selesai |
| **M3 Naik Kelas** | Mapping, pratinjau, commit, cancel, audit | Selesai (override per siswa P1) |
| **M4 Rekap + Laporan** | Rekap absensi, coverage jurnal, export Excel analitik | Selesai |
| **M5 Pilot** | UAT, perbaikan, dokumentasi | Belum |

---

## 11. Risiko dan Mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Guru lupa mengisi jurnal | Data tidak lengkap | Dashboard “belum diisi” + monitoring Waka |
| Salah eksekusi naik kelas | Data siswa rusak | Pratinjau, commit atomik, cancel batch, audit |
| Nilai berubah setelah rapor final | Rapor historis tidak konsisten | Snapshot `final_grades`, lock, unlock Admin + audit |
| Bobot/komponen nilai belum lengkap | Finalisasi salah | Blokir finalisasi, tampilkan komponen kosong per siswa |
| Guru mengubah nilai siswa lain | Kebocoran/kecurangan | Ownership check via `schedules`, permission, audit |
| Kuota Neon habis | Aplikasi down | Query efisien, index, pantau usage |
| Vercel Hobby komersial | Pelanggaran ToS | Dokumentasikan upgrade |
| Perubahan jadwal setelah jurnal | Data tidak konsisten | Snapshot `journals.teacher_id`, larang hapus slot ber-jurnal |
| Timezone server | Salah hari | Helper tanggal `Asia/Jakarta` di `lib/date.ts` |

---

## 12. Pertanyaan Terbuka

1. Apakah Waka boleh eksekusi promosi? **Keputusan v1: hanya Admin.**
2. Window edit jurnal? **Keputusan v1: tanpa batas; P1 7 hari.**
3. Wali kelas eksplisit? **Tidak; gunakan `classes.homeroom_teacher_id`.**
4. Retensi data lulusan? **Belum diputuskan; data tidak dihapus pada v1.**
5. Jurnal untuk KBM di luar jadwal? **Tidak ada di v1.**
6. Predikat/deskripsi rapor dan integrasi nilai ke promosi? **Fase lanjutan; fase 1 menyimpan snapshot nilai akhir.**
7. Akses nilai untuk siswa/orang tua? **Fase lanjutan; fase 1 hanya Admin, Waka, dan Guru.**

---

## 13. Glosarium

- **Jurnal** — catatan satu pertemuan KBM, terikat `schedule_id` + `date`.
- **Slot jadwal** — kombinasi guru × mapel × kelas × semester × hari × jam.
- **Hari aktif** — hari dalam sepekan yang dipakai pada suatu semester (`semester_days`).
- **Susunan jam** — daftar entri jam per hari berisi jam pelajaran, istirahat, atau waktu sholat beserta jam mulai/selesai.
- **JP mapel kelas** — jumlah jam pelajaran mingguan suatu mapel pada suatu kelas (`class_subjects`).
- **Pembagian JP** — alokasi JP mapel kelas ke satu atau beberapa guru (`teaching_assignments`).
- **Draft generator** — hasil pratinjau jadwal (`schedule_runs`) yang belum mengubah `schedules` sampai di-commit.
- **Kalender akademik** — event berbasis rentang tanggal (libur/ujian/kegiatan) yang dapat mengecualikan monitoring jurnal.
- **Enrollment** — penempatan siswa pada kelas di tahun ajaran tertentu.
- **Batch promosi** — satu eksekusi naik kelas untuk transisi tahun ajaran.
- **Coverage jurnal** — persentase slot yang sudah diisi jurnal pada periode tertentu.
- **Snapshot guru** — `journals.teacher_id` disalin saat jurnal dibuat agar histori tidak berubah.
- **Asesmen formatif** — penilaian untuk umpan balik pembelajaran (Tugas, Kuis, Praktik, Proyek).
- **Asesmen sumatif** — penilaian untuk laporan capaian (Ulangan Harian, ASTS, ASAT).
- **Skema penilaian** — bobot absensi, formatif, dan sumatif per semester + mapel; total 100%.
- **Nilai akhir** — hasil berbobot komponen absensi, formatif, dan sumatif yang disimpan sebagai snapshot di `final_grades`.
- **Nilai absensi** — persentase kehadiran dari jurnal; `ALPA_ONLY` hanya mengurangi alpa, `ALL_ABSENCES` mengurangi semua ketidakhadiran.


