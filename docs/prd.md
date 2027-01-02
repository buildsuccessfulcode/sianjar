# PRD — SiJAR

| Field | Value |
|---|---|
| Produk | SiJAR — Sistem Informasi Akademik Sekolah (single-tenant, 1.500 siswa / 80 guru / 60 kelas) |
| Status | Aktif — acuan implementasi |
| Versi | 1.6 (2027-01-02); disinkronkan dengan kode 2027-01-02 (redesain UI/UX role-adaptive) |

## 1. Produk, Tujuan, Ruang Lingkup

Nilai utama: **single input, multi output** — satu jurnal per pertemuan menghasilkan riwayat mengajar, absensi, monitoring Waka/Admin, rekap, dan dasar nilai rapor. Modul: jurnal, jadwal, absensi, penilaian, kurikulum & generator jadwal, kalender akademik, kenaikan kelas, audit log.

Masalah yang diselesaikan: duplikasi jurnal/absensi; Waka tidak punya visibilitas coverage real-time; absensi harian tidak granular per mapel; riwayat kelas siswa hilang saat ditimpa; naik kelas manual tanpa pratinjau/audit/rollback.

**Tujuan:** G1 jurnal+absensi <2 menit/pertemuan; G2 Waka melihat coverage harian; G3 riwayat absensi per siswa/mapel lintas tahun; G4 naik kelas atomik & auditable sekali setahun.

**Metrik pasca-pilot (3 bulan):** slot berjurnal ≥90%/minggu; waktu isi jurnal ≤2 menit; error transaksi jurnal+absensi <0,5%; keluhan duplikasi 0.

**Non-goals v1:** mobile native (cukup responsive/PWA-ready); notifikasi WA/SMS orang tua; modul keuangan/PPDB/inventaris/e-learning; P5, PKL, UKK, ranking, akses nilai siswa/orang tua, integrasi nilai ke promosi (fase lanjutan); multi-sekolah; Dapodik; import CSV guru (P1; import Excel siswa tersedia); override status promosi per siswa via UI (P1; backend mendukung status per enrollment); edit jurnal dibatasi 7 hari (P1; v1 tanpa batas untuk guru pemilik/Admin).

**Peran:**

| Peran | Deskripsi | Akses utama |
|---|---|---|
| ADMIN | Operator sekolah/TU | Semua modul, master data, commit/cancel promosi, audit (termasuk hapus audit) |
| WAKA_KURIKULUM | Penanggung jawab jadwal/monitoring KBM; bisa juga mengajar | Kelola jadwal/kurikulum/kalender, monitoring, rekap, persiapan promosi |
| GURU | Pengguna utama | Jadwal/jurnal miliknya, absensi kelas diajar, nilai & rekap kelas diajar |

- Multi-role via `user_roles`; permission = gabungan semua role. Waka yang mengajar wajib punya `WAKA_KURIKULUM` + `GURU`.
- Role guru ditentukan role `GURU`, bukan semata-mata adanya `teacher_profiles`; seed & CRUD guru selalu membuat keduanya.

## 2. Permission & Ownership (KANONIK)

Matrix statis di `lib/permissions.ts`.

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
| `delete:audit_log` | ✅ | ❌ | ❌ |
| `read:nilai_own` | ✅ | ✅ | ✅ |
| `manage:nilai_own` | ✅ | ✅ (jika mengajar) | ✅ (kelas/mapel sendiri) |
| `read:nilai_all` | ✅ | ✅ | ❌ |
| `manage:assessment_categories` | ✅ | ✅ | ❌ |
| `manage:grading_scheme` | ✅ | ✅ | ❌ |
| `finalize:nilai` | ✅ | ✅ | ❌ |
| `read:rapor` | ✅ | ✅ | ✅ (kelas/mapel sendiri) |

**Aturan ownership/validasi server (wajib di data-access/action, bukan hanya sembunyikan tombol):**

- Guru hanya boleh membuat jurnal untuk `schedule.teacher_id === user.id`; hanya guru pemilik jurnal atau Admin yang boleh mengedit.
- Guru hanya melihat rekap/kelas-mapel yang diajar; wali kelas membaca nilai kelasnya via `classes.homeroom_teacher_id` (bukan role).
- Hanya Admin commit/cancel promosi; Waka melihat pratinjau; Waka audit read-only.
- Guru hanya mengelola asesmen/nilai untuk `class + subject + semester` yang ada di `schedules` miliknya; Admin semua; Waka baca semua + finalisasi, input nilai mengikuti jadwal yang diajar.
- Perubahan asesmen/nilai ditolak jika `final_grades` scope sudah `FINAL`/`LOCKED`.
- Finalisasi diblokir sampai semua komponen berbobot lengkap; unlock hanya Admin dengan alasan.
- Unduhan nilai akhir: `read:nilai_own` + `assertScopeReadable` (guru pengampu, wali kelas, Admin, Waka); hanya snapshot `FINAL`/`LOCKED`; route mengembalikan `409` jika belum final.
- Kategori asesmen wajib bermode; asesmen hanya boleh memakai kategori bermode sama; mode kategori tidak boleh diubah jika sudah dipakai asesmen.
- Semua schema validasi di `lib/validators/*`; `assertPermission()` wajib di setiap Server Action.

## 3. Functional Requirements

### FR-01 Auth & Akun — P0

- Email/password bcrypt cost 10; Auth.js v5 Credentials; JWT session 7 hari, cookie httpOnly.
- Login gagal → pesan generik “Email atau password salah.”; sukses → `/dashboard`; logout menghapus cookie.
- User nonaktif (`is_active=false`) atau soft-deleted tidak bisa login; session diperbarui dari DB saat login; `authorize()` memvalidasi `loginSchema`, cek user aktif, `bcrypt.compare`, ambil roles dari `user_roles`.
- Multi-role via `user_roles`; `assertPermission(permission)` di DAL/action; tanpa email verification.
- Ubah password sendiri (`/akun/password`): verifikasi password lama, password baru minimal 8 karakter dan harus berbeda dari password lama, tercatat di audit log; tidak memaksa logout (login berikutnya pakai password baru).

### FR-02 Master Data — P0

- CRUD tahun ajaran + aktivasi (hanya satu aktif), semester + aktivasi, jurusan, kelas, mapel, guru, siswa; enrollment; mapping guru–mapel.
- Enrollment manual satuan & massal (checklist siswa per kelas), ubah kelas/status, pindah kelas massal, ubah status massal, reaktivasi; hanya dalam tahun ajaran sama; kenaikan tahun ajaran lewat `/promosi`. Enrollment massal melewati siswa yang sudah terdaftar dan melaporkan jumlahnya.
- Mapping guru–mapel massal (satu guru, banyak mapel) melewati mapping yang sudah ada.
- Semua tabel master punya `created_at`, `updated_at`, `deleted_at` bila relevan.
- **Nonaktifkan** = `is_active = false` tanpa hapus; baris tetap tampil di filter Nonaktif dan dapat diaktifkan kembali. Menonaktifkan guru/siswa hanya ubah `is_active`. Soft delete (`deleted_at`) dipakai untuk jadwal & arsip transaksi; data soft-deleted tidak tampil di daftar operasional.
- **Hapus** = hard delete hanya jika belum dipakai; jika ada relasi server menolak dengan pesan menyarankan Nonaktifkan. Tersedia untuk tahun ajaran, semester, jurusan, kelas, mapel, guru, siswa, kategori nilai, skema nilai dengan guard relasi. Jurnal, absensi, nilai final tidak boleh dihapus permanen (koreksi via edit/void terkontrol).
- Semua aktivasi/nonaktivasi/hapus dicatat di `audit_logs`.
- Siswa: aksi massal aktif/nonaktif untuk baris halaman aktif; seleksi lintas halaman belum ada.
- Admin dapat reset password guru ke `test1234` dari daftar guru dengan konfirmasi + audit.
- Validasi unik: nama tahun ajaran, kode jurusan, kode mapel, NISN, NIP, email user, kombinasi kelas `(academic_year_id, department_id, grade_level, section)`.
- Hanya satu tahun ajaran aktif dan satu semester aktif; semester aktif harus pada tahun ajaran aktif.
- Guru = `users` + role `GURU` + `teacher_profiles`.
- Semua daftar master: pencarian server-side, filter status (Aktif/Nonaktif/Semua bila berlaku), sorting, pagination (default 20, opsi 10/20/50/100), per-page. Tabel kosong menampilkan empty state dengan tombol **Reset Filter**; baris nonaktif memakai badge netral `Nonaktif`.

### FR-03 Jadwal, Hari Aktif, Susunan Jam — P0

- CRUD jadwal per semester terikat semester, kelas, mapel, guru, hari, rentang periode (`period_start`/`period_end`), ruang.
- Validasi bentrok guru dan kelas: overlap interval pada semester + hari sama, mengecualikan `id` yang diedit dan baris soft-deleted.
- Hari aktif per semester (`semester_days`): 7 baris, default Senin–Jumat; Sabtu/Minggu dapat diaktifkan; menonaktifkan hari berjadwal ditolak. Hari aktif wajib punya minimal satu slot `LESSON` sebelum generator.
- Susunan jam per hari (`time_slots`): jenis `LESSON`/`BREAK`/`PRAYER`, tiap entri punya jam mulai/selesai; `LESSON` punya nomor urut 1–20; jam antar entri tidak overlap dalam satu hari; nomor jam unik per hari per semester; seed contoh memuat jam pelajaran, istirahat, dan sholat dzuhur; dapat disalin dari hari lain. Istirahat/sholat tidak membuat baris `schedules`.
- `schedules.period_start`/`period_end` wajib merujuk nomor jam `LESSON` yang tersedia pada hari tersebut; jadwal manual hanya pada hari aktif.
- Jadwal ber-jurnal tidak boleh dihapus; perubahan guru pada slot ber-jurnal boleh karena `journals.teacher_id` snapshot.
- Tampilan: guru melihat kalender mingguan baris per hari (mobile tab hari sticky horizontal; tiap hari memakai jam sendiri; chip istirahat/sholat bergaya tipis `slate` dashed; hari tanpa jam menampilkan pesan + ajakan atur jam). Admin/Waka memakai editor interaktif split-pane + daftar audit di bawahnya.
- Editor interaktif Admin/Waka: grid mingguan pastel per mapel per kelas/guru; sidebar kelas/guru; inspector kanan **collapsible** dengan tab **Detail Blok** (ubah JP/mapel/guru/kelas/ruang, pindah/tukar, pecah/gabung/hapus/tambah) dan **Perlu Perhatian** (bentrok, slot kosong, guru overload, JP target vs aktual, pola sesi target Global/Override vs aktual, jadwal di luar kurikulum; klik temuan fokus kelas/guru). Pindah klik + drag-drop, tukar blok durasi sama; staged changes dengan **floating bottom action bar** (jumlah perubahan, Undo, Redo, Batal, Simpan Batch) yang hanya muncul saat ada perubahan belum disimpan; validasi bentrok/mapping/hari/jam di klien & server; transaksi batch + audit per jadwal.
- Filter guru/kelas/mapel/hari + pencarian (Admin/Waka); daftar audit sorting, grouping per hari, pagination server-side.
- **Kosongkan Jadwal** per semester (Admin/Waka): soft delete semua jadwal aktif semester, transaksi + audit `schedule.delete_all`; ditolak seluruhnya jika ada jadwal ber-jurnal.
- **Salin Jadwal** dari semester sebelumnya (P1): sumber semester lebih awal (default terdekat); salin susunan jam hanya jika semester tujuan belum punya jam; mapping kelas mengikuti aturan promosi/kenaikan tingkat (X→XI), kelas tanpa padanan dilewati; jadwal dengan mapping/jam/bentrok bermasalah dilewati dan dilaporkan; satu transaksi + audit; tidak menghapus data tujuan.
- Export jadwal pelajaran `.xlsx` matriks (Admin/Waka, `manage:jadwal`): satu sheet kolom hari/jam/waktu + pasangan Mapel–Guru per kelas, baris istirahat/sholat ter-merge, label hari vertikal, kolom `CEK GURU` berisi rumus `DUPLIKAT` + conditional formatting merah.
- Variasi jam per hari didukung (mis. Jumat pendek); pola per pekan (pekan ujian) P2.

### FR-04 Jurnal & Absensi — P0

- Form jurnal per slot jadwal + tanggal; field materi (wajib), aktivitas (wajib), catatan (opsional).
- Absensi exception-based: semua siswa default `HADIR`; guru hanya mengubah ketidakhadiran; status `SAKIT`, `IZIN`, `ALPA`, `DISPENSASI`; hanya baris tidak hadir disimpan ke `attendance_records`; catatan opsional per siswa.
- Jurnal + absensi disimpan dalam **satu transaksi atomik**; unique `(schedule_id, date)`; jurnal ganda ditolak kecuali sedang mengedit jurnal yang sama.
- Setelah simpan diarahkan ke detail jurnal; edit hanya guru pemilik atau Admin.
- Riwayat jurnal guru + monitoring semua jurnal: pencarian materi/aktivitas/guru/mapel/kelas; filter semester/tanggal/guru/kelas/mapel; sorting; grouping per tanggal; pagination server-side; detail menampilkan daftar hadir/tidak hadir + statistik.
- Dashboard guru: header tanggal Indonesia (zona `Asia/Jakarta`), jadwal hari ini sebagai kartu vertikal (rentang jam aktual + JP, mapel/kelas, status `Belum diisi`/`Sudah diisi`, tombol `Isi Jurnal`/`Lihat / Edit`), hanya milik guru login, semester aktif, empty state. Semua role di mobile/tablet (`< lg`) memakai bottom navigation bar berisi 4 tab pintasan utama (Hari Ini/Dashboard, Jadwal, Jurnal, Nilai) + tab **Menu** yang membuka drawer berisi **menu lengkap yang sama dengan desktop** sesuai role/permission (termasuk Rekap Absensi untuk guru dan seluruh section Admin/Waka). Di desktop (`>= lg`) guru murni memakai sidebar ramping 5 menu, sedangkan Admin/Waka/multi-role memakai sidebar collapsible ber-section. Multi-role (Waka+Guru) memakai dashboard dua zona: Zona 1 jadwal mengajar saya di atas, Zona 2 monitoring coverage sekolah di bawah.
- Form jurnal: header ringkas sticky (mapel, kelas, tanggal, JP), materi & aktivitas textarea, catatan opsional dalam accordion, absensi memakai segmented pill `H/S/I/A/D` + pencarian siswa, ringkasan live, dan sticky bottom action bar dengan tombol submit full-width + state pending.
- Monitoring Waka/Admin: ringkasan 4 KPI (total slot, sudah diisi, belum diisi, coverage %); hari libur menampilkan coverage `N/A` dan menyembunyikan daftar belum diisi; daftar belum diisi (guru, mapel, kelas, jam) dengan filter cepat kelas/mapel/guru; pilih tanggal monitoring.
- Hari libur (`affects_journal=true`) pada dashboard/monitoring: banner “Hari libur: <nama>”, coverage `N/A`, sembunyikan “belum diisi”; **Tandai Libur** cepat dengan peringatan jumlah jurnal existing dan jurnal tidak dihapus.
- Window edit 7 hari — P1.

### FR-05 Naik Kelas / Promosi — P0

- Pilih tahun ajaran asal & tujuan; mapping dari `class_promotion_rules`; jika belum ada dibuat mapping default: grade <12 → `PROMOTE` ke kelas tujuan grade+1 + section sama bila tersedia; grade 12 → `GRADUATE`.
- Pratinjau menampilkan jumlah siswa per kelas dan ringkasan aksi; Waka dapat melihat pratinjau.
- Commit atomik hanya Admin: buat `promotion_batches` `COMMITTED`, buat enrollment baru, tandai enrollment asal `COMPLETED`/`GRADUATED`; enrollment asal tidak dihapus; audit. Commit melalui Confirmation Modal yang merangkum dampak angka (total siswa aktif, naik kelas, lulus, tinggal) + checkbox konfirmasi yang wajib dicentang sebelum tombol konfirmasi aktif.
- Cancel hanya batch `COMMITTED`, hanya Admin, hanya selama tahun ajaran tujuan belum aktif; hapus enrollment baru terkait batch, kembalikan enrollment asal `ACTIVE` + kosongkan `promotion_batch_id`, batch `CANCELLED` + audit.
- Tidak boleh commit jika tahun tujuan sudah aktif.
- Override status promosi per siswa via UI — P1 (backend mendukung status per enrollment); export hasil promosi — P1.

### FR-06 Rekap & Laporan — P0

- Rekap absensi filter rentang tanggal, kelas, mapel; kolom siswa, NISN, kelas, sakit, izin, alpa, dispensasi, total tidak hadir; ringkasan per kelas; pencarian siswa, sorting, pagination server-side; guru hanya kelas/mapel yang diajar.
- Rekap jurnal per guru/periode; dashboard coverage harian.
- Export Excel `.xlsx` rekap absensi sesuai filter aktif: sheet Ringkasan, Rekap per Kelas, Rekap per Mapel, Rekap Kelas-Mapel, Detail Siswa, Rekap Siswa-Mapel, Metodologi. Metrik: sesi/jurnal, siswa-sesi potensial, tingkat kehadiran/ketidakhadiran, persentase per status, tingkat risiko.
- Rekap halaman hanya menampilkan siswa dengan minimal satu ketidakhadiran; export memuat seluruh siswa aktif pada kelas bersesi agar persentase terhitung.
- Kehadiran = sesi jurnal × siswa aktif − ketidakhadiran, memakai enrollment saat laporan dibuat.
- Download Excel siswa & guru (`.xlsx`) mengikuti filter aktif (tahun ajaran, kelas, gender, status, enrollment, mapel, pencarian) dan urutan tampilan, tanpa pagination.

### FR-07 Audit Log — P1 (aksi kritis)

- Mencatat minimal create/update/delete jadwal, commit/cancel promosi, perubahan status tahun ajaran/semester, ubah password, penilaian/finalisasi/lock/unlock, dataset master (daftar lengkap di `docs/architecture.md`).
- Menampilkan waktu, aktor, action, entity, payload ringkas; filter aktor/aksi/entitas/tanggal, pencarian, sorting, pagination server-side.
- Waka read-only. Admin (`delete:audit_log`) dapat hapus log tunggal, hapus massal hasil filter (wajib minimal satu filter), dan bersihkan log lebih lama dari N bulan (validasi 1–120 bulan; UI 3/6/12/24); aksi tercatat `audit.delete`/`audit.purge` dalam transaksi yang sama.

### FR-08 Import/Export Excel Siswa — P1

- `/admin/siswa`: unduh template `.xlsx` (mengikuti tahun ajaran filter, `?year=<id>`) dan unggah kembali.
- Template sheet **Siswa** kolom NISN, Nama Lengkap, Jenis Kelamin (`L/P`), Tanggal Lahir (opsional `YYYY-MM-DD`), Kelas (opsional); sheet **Kelas** daftar kelas valid; sheet **Petunjuk**. NISN disimpan sebagai teks.
- Jika Kolom Kelas diisi: import sekaligus membuat enrollment pada tahun ajaran tersebut dalam transaksi sama; nama kelas harus cocok.
- NISN yang sudah terdaftar tidak dibuat ulang, tetapi tetap dapat di-enroll jika belum punya enrollment di tahun itu.
- Validasi seluruh baris sebelum insert; file dengan baris error ditolak dengan laporan nomor baris; NISN duplikat dalam file error.
- Batas: file `.xlsx` maks 5 MB dan 5.000 baris. Insert siswa, insert/reactivate enrollment, audit satu transaksi.
- Excel import kurikulum & generator: lihat FR-10. Import guru belum ada.

### FR-09 Notifikasi In-App — P2

- Banner jadwal belum diisi tampil di dashboard guru; belum ada notifikasi in-app persisten.

### FR-10 Kurikulum Kelas & Generator Jadwal — P0 (diimplementasikan)

- `class_subjects`: JP mingguan (`weekly_periods`, 1–40) per kelas per mapel, berlaku satu tahun ajaran (kedua semester). `teaching_assignments`: pembagian JP ke guru (`weekly_periods` 1–40) + override sesi opsional `session_sizes` (array 1–40, total = JP guru). `session_patterns`: katalog opsi pola sesi global per JP guru (`weekly_periods`, `sizes` 1–40, `sort_order`), total tiap pola = JP.
- Invariant: total JP guru = JP mapel; guru terpetakan di `teacher_subjects`; override `session_sizes` bila diisi berisi bilangan bulat 1–40 dan totalnya = JP guru; tiap baris `session_patterns` memiliki `SUM(sizes) = weekly_periods`; satu JP dapat banyak opsi pola (mis. 6 JP → `4+2`, `3+3`, `2+2+2`).
- `/kurikulum` (Admin/Waka, `manage:kurikulum`): pilih tahun ajaran & kelas; atur JP mapel + pembagian guru + sesi; tambah mapel massal via checklist (lewati yang sudah ada); modal gabungan ubah JP + pembagian guru + sesi (JP dapat diturunkan asal total guru/sesi disesuaikan; tanpa guru terpetakan JP boleh diubah); hapus mapel dari kelas beserta pembagian gurunya; Pola Sesi Global dikelola per JP (tambah/ubah menerima banyak pola satu per baris, ubah mengganti seluruh opsi atomik, hapus semua opsi JP); peringatan total JP kelas ≠ kapasitas semester.
- Import Excel kurikulum: template `.xlsx` kolom Kelas, Kode Mapel, Nama Mapel, JP per Minggu untuk semua kelas tahun ajaran terpilih; baris duplikat kelas+mapel dijumlahkan; mapel dicocokkan kode aktif (tidak membuat mapel baru); file ditolak seluruhnya bila ada baris tidak valid; idempotent: entri baru dibuat, entri lama diperbarui selama tidak lebih kecil dari total JP guru; pembagian sesi diatur setelah import; upsert + proteksi JP guru + audit dalam transaksi; unduh template ber-permission. Batas: 2.000 baris, 5 MB.
- Readiness generator (`/jadwal/generate`, `manage:jadwal`): ditampilkan sebagai **checklist vertikal** dengan ikon status tegas (`✓` hijau, `!` kuning warning, `✕` merah error) dan deep-link perbaikan per baris (`/kurikulum`, `/kurikulum#pola-sesi`, `/jadwal/jam`); jika ada error, alert error terakhir tampil jelas dan tombol Buat Pratinjau disabled. Aturan: hari aktif punya jam, kurikulum tersedia, mapping lengkap, total JP efektif tiap kelas **sama dengan** kapasitas minggu (Σ slot `LESSON` per hari aktif di `/jadwal/jam`); kapasitas 0 JP error; kekurangan maupun kelebihan kapasitas kelas error; beban guru melebihi kapasitas error; JP mapel belum terbagi penuh error; override sesi ≠ JP guru error; JP punya pola global tetapi tak ada opsi feasible error; JP tanpa pola & tanpa override → fallback fleksibel + warning.
- Pola/override strict: tiap ukuran sesi wajib blok utuh berurutan dalam satu hari, tidak dipecah; sesi dari assignment yang sama wajib di hari berbeda (maksimal satu sesi/hari); pola feasible bila jumlah sesi ≤ hari aktif dan tiap sesi muat dalam jam berurutan pada hari berbeda; `sort_order` pola preferensi lunak. Generator memilih salah satu opsi feasible.
- Algoritma: heuristik greedy/penalty/randomized restart/repair merapikan blok (`maxConsecutive` fallback default 2, `restarts` default 24); jika masih ada slot kosong fallback CP-SAT (`or-tools-wasm`) dengan hard constraint setiap slot kelas terisi (`addExactlyOne`), bentrok guru, pemilihan opsi pola + penalti urutan, hint heuristik, batas waktu `timeLimitSeconds` (default 20, 1–120). Kapasitas mengikuti jam aktual tiap hari (bukan angka tetap).
- Generate ditolak bila solver `INFEASIBLE`/`UNKNOWN`/`ERROR` dengan status & alasan dibedakan; `INFEASIBLE` dengan sesi strict menjalankan diagnosa relaksasi sesi fleksibel. Tidak menyimpan draft bila gagal; error terakhir disimpan per semester di `schedule_generation_errors` (pesan, waktu, user, opsi), tampil persisten di `/jadwal/generate`, dihapus otomatis setelah generate berikutnya berhasil; audit `schedule.run.failed`.
- Draft disimpan di `schedule_runs` `DRAFT` dengan `payload` termasuk `selectedPatterns`; menampilkan alert bar **“Mode Pratinjau (DRAFT) — Jadwal aktif belum berubah.”** beserta tombol Commit ke Jadwal Aktif / Batalkan Draft; analitik pola (metrik, distribusi, ringkasan per kelas, detail mapel/guru/JP/pola/sesi/sumber Global/Override), pratinjau per kelas per hari `X/Y JP`, daftar jam kosong untuk draft lama; audit `schedule.run.create`.
- Commit memvalidasi ulang hari aktif, periode, konflik guru/kelas, mapping, dan **coverage penuh** (rollback/tolak bila ada jam kosong); audit `schedule.run.commit`; cancel ubah status `CANCELLED` + audit; run `DRAFT`/`CANCELLED` dapat dihapus permanen + audit `schedule.run.delete`, run `COMMITTED` dilindungi. Setelah commit diarahkan ke `/jadwal` editor. Draft tidak mengubah `schedules` sampai commit.

### FR-11 Kalender Akademik & Hari Libur — P0

- `semester_calendar_events` berbasis rentang tanggal; jenis `HOLIDAY`, `EXAM`, `EVENT`, `OTHER`; `affects_journal` default true; catatan opsional.
- `/kalender-akademik` (Admin/Waka, `manage:kalender_akademik`): daftar per semester, filter bulan, CRUD; libur sehari `start_date = end_date`.
- Validasi: rentang di dalam semester, `end_date >= start_date`, tidak overlap dengan event lain pada semester sama; input retroaktif diizinkan.
- `affects_journal=true` mengecualikan monitoring/coverage; dashboard & monitoring menampilkan state libur; jurnal existing tetap tersimpan, tidak dihapus, tetap dihitung di rekap absensi; retroaktif tidak mengubah histori/snapshot coverage. `saveJournal` tidak diblokir pada hari libur.
- Aksi cepat Tandai Libur dari monitoring: prefill tanggal, `HOLIDAY`, `affects_journal=true`, peringatan jumlah jurnal existing.

### FR-12 Penilaian Siswa — P0

- `assessment_categories`: nama + `default_mode` wajib `FORMATIF`/`SUMATIF`; unique `(nama, mode)` untuk baris belum dihapus; seed default 11 kategori (Tugas, Kuis, Praktik, Proyek, Ulangan Harian, ASTS, ASAT, Lainnya; Praktik/Proyek/Lainnya tersedia untuk Formatif & Sumatif); nonaktif tanpa hapus asesmen lama; hard delete hanya jika belum dipakai asesmen; mode tidak boleh diubah jika sudah dipakai asesmen.
- `grading_schemes` per semester + mapel: bobot absensi, formatif, sumatif (masing-masing ≥0, total 100%), kebijakan absensi `ALPA_ONLY` (default) / `ALL_ABSENCES`, `kktp` opsional, `rounding` 0–2 desimal; satu skema aktif per semester+mapel; fallback bila belum ada: absensi 10%, formatif 40%, sumatif 50%, `ALPA_ONLY`, pembulatan 0.
- `assessments`: mode `FORMATIF`/`SUMATIF`, kategori bermode sama, judul, tanggal opsional, `max_score > 0` default 100, `weight` opsional ≥0, status `DRAFT`/`SUBMITTED`/`LOCKED`; unique `(semester_id, class_id, subject_id, title)` untuk belum dihapus; tahun ajaran diturunkan dari `semester_id`.
- `grade_entries`: per siswa per asesmen; skor `0..max_score`, `remedial_score` tersimpan (belum dipakai rumus/UI), catatan opsional; simpan nilai mengubah asesmen `SUBMITTED` jika semua siswa terisi, selain itu `DRAFT`.
- Rumus: `nilai_formatif` = rata-rata berbobot asesmen FORMATIF; `nilai_sumatif` = rata-rata berbobot asesmen SUMATIF; asesmen `weight` kosong dihitung bobot 1; nilai asesmen dinormalisasi `score / max_score × 100`; `nilai_akhir = (w_absensi×nilai_absensi + w_formatif×nilai_formatif + w_sumatif×nilai_sumatif)/100`; pembulatan mengikuti `rounding`.
- Nilai absensi dari jurnal + absensi: `ALPA_ONLY` hanya mengurangi alpa: `(total_sesi − jumlah_ALPA)/total_sesi×100`; `ALL_ABSENCES` mengurangi sakit+izin+alpa+dispensasi: `(total_sesi − total_ketidakhadiran)/total_sesi×100`; `total_sesi` = jurnal kelas+mapel+semester; jika belum ada jurnal dan bobot absensi >0 → komponen belum lengkap.
- Finalisasi diblokir bila ada komponen berbobot atau siswa belum lengkap; finalisasi menyimpan snapshot `final_grades` + `weights_snapshot` status `FINAL` (transaksi + audit `nilai.finalize`).
- Lock: `final_grades` scope → `LOCKED` + `locked_at`/`locked_by`, asesmen scope → `LOCKED`, audit `nilai.lock`. Unlock hanya Admin melalui Confirmation Modal yang mewajibkan input **Alasan Unlock** (minimal 5 karakter) sebelum tombol konfirmasi aktif; `final_grades` → `DRAFT`, asesmen → `SUBMITTED`, audit `nilai.unlock`. Selama `FINAL`/`LOCKED`, perubahan asesmen/nilai/skema ditolak.
- UI penilaian: form buat asesmen memakai 2 kartu radio besar `FORMATIF`/`SUMATIF` sebelum dropdown kategori terfilter; halaman kelas-mapel menampilkan banner status `DRAFT`/`FINAL`/`LOCKED` tegas, rekap siswa sticky first column, highlight `bg-rose-50/60` di bawah KKTP, dan tombol **Filter siswa belum dinilai** saat finalisasi diblokir; grid input nilai memakai `inputmode="decimal"` dan sticky kolom siswa.
- Guru kelola hanya kelas-mapel di jadwalnya; wali kelas baca kelasnya; Admin semua; Waka baca semua + finalisasi.
- Setelah `FINAL`/`LOCKED`, guru pengampu & wali kelas dapat unduh daftar nilai akhir `.xlsx` dari snapshot (`/nilai/[classId]/[subjectId]/export`); `DRAFT` tidak bisa (409).
- `/nilai/rekap`: matriks siswa aktif × mapel kurikulum kelas; Admin/Waka semua kelas, wali kelas kelasnya; snapshot `FINAL`/`LOCKED`; sel belum final ditandai kuning dihitung belum lengkap; export Excel 3 sheet (Rekap Nilai, Status Finalisasi, Detail Komponen); boleh export walau sebagian belum final + banner peringatan.
- P5/PKL/UKK, remedial otomatis, predikat/deskripsi, ranking, akses siswa/orang tua, integrasi nilai ke promosi: di luar fase 1/scope.

## 4. Non-Functional Requirements

| Aspek | Target |
|---|---|
| Performa | TTFB halaman utama <2 detik; query DB <200 ms |
| Skalabilitas | 1.500 siswa, 80 guru, 60 kelas, ±50.000 jurnal/tahun; daftar server-side (default 20, opsi 10/20/50/100) |
| Availability | 99% best effort Hobby tier |
| Keamanan | bcrypt, cookie httpOnly, CSRF bawaan Server Actions/Auth.js, otorisasi DAL/action |
| Aksesibilitas | WCAG 2.1 AA alur utama; target sentuh ≥44 px (`h-11`), fokus keyboard terlihat (`focus-visible:ring`), Esc menutup modal, input mobile `text-base` (16 px) |
| Auditabilitas | Aksi kritis di `audit_logs` |
| Backup | Neon PITR sesuai tier + export Excel rekap |
| Zona waktu | “Hari ini” dihitung `Asia/Jakarta` |

## 5. Batasan Teknis & Keputusan

- Vercel Hobby hanya non-komersial; upgrade wajib jika dikomersialkan. Neon Free: 1 GB storage, 100 CU-hours/bulan; HTTP driver untuk query biasa, Pool untuk transaksi.
- Auth.js v5 Credentials tanpa verifikasi email; tanpa Redis/queue; semua proses sinkron; promosi batch insert satu transaksi.
- Cache Components dimatikan; dashboard dynamic rendering; caching selektif bila perlu.
- Form native `<form>` + Server Actions + `useActionState`/`useFormStatus`; Zod single source validasi; tanpa react-hook-form. UI primitives lokal `components/ui` gaya shadcn/ui tanpa Radix. Font utama Plus Jakarta Sans; token warna & status semantik mengikuti `docs/panduan_redesain_ui_ux_sijar.md` dan `docs/ui-ux-concept.md`; navigasi role-adaptive (semua role memakai bottom nav + drawer Menu full di mobile/tablet; guru mobile-first, Admin/Waka desktop-first sidebar ber-section).
- Asumsi sekolah punya koneksi internet stabil.
- Milestone M0–M4 selesai; M5 Pilot belum — detail status & gap: `docs/implementation-status.md`.

## 6. Keputusan Produk

1. Waka tidak boleh eksekusi promosi — hanya Admin.
2. Window edit jurnal: v1 tanpa batas; P1 7 hari.
3. Wali kelas eksplisit? Tidak; pakai `classes.homeroom_teacher_id`.
4. Retensi data lulusan: belum diputuskan; data tidak dihapus di v1.
5. Jurnal KBM di luar jadwal: tidak ada di v1.
6. Predikat/deskripsi rapor & integrasi nilai ke promosi: fase lanjutan; fase 1 simpan snapshot nilai akhir.
7. Akses nilai siswa/orang tua: fase lanjutan; fase 1 hanya Admin, Waka, Guru.

## 7. Glosarium

- **Jurnal** — catatan satu pertemuan KBM, terikat `schedule_id` + `date`.
- **Slot jadwal** — kombinasi guru × mapel × kelas × semester × hari × jam.
- **Hari aktif** — hari sepekan yang dipakai pada suatu semester (`semester_days`).
- **Susunan jam** — entri jam per hari: pelajaran, istirahat, atau sholat beserta mulai/selesai (`time_slots`).
- **JP mapel kelas** — JP mingguan mapel pada kelas (`class_subjects`).
- **Pembagian JP** — alokasi JP mapel kelas ke guru (`teaching_assignments`).
- **Pola sesi global** — opsi ukuran sesi per JP guru (`session_patterns`).
- **Draft generator** — pratinjau `schedule_runs` yang belum mengubah `schedules`.
- **Kalender akademik** — event rentang tanggal libur/ujian/kegiatan yang dapat mengecualikan monitoring.
- **Enrollment** — penempatan siswa pada kelas di tahun ajaran tertentu.
- **Batch promosi** — satu eksekusi naik kelas untuk transisi tahun ajaran.
- **Coverage jurnal** — persentase slot berjurnal pada periode tertentu.
- **Snapshot guru** — `journals.teacher_id` disalin saat jurnal dibuat.
- **Asesmen formatif** — penilaian umpan balik pembelajaran (Tugas, Kuis, Praktik, Proyek).
- **Asesmen sumatif** — penilaian laporan capaian (Ulangan Harian, ASTS, ASAT).
- **Skema penilaian** — bobot absensi, formatif, sumatif per semester+mapel total 100%.
- **Nilai akhir** — hasil berbobot komponen yang disimpan sebagai snapshot `final_grades`.
- **Nilai absensi** — persentase kehadiran dari jurnal; `ALPA_ONLY` hanya alpa, `ALL_ABSENCES` semua ketidakhadiran.
