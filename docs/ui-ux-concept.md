# UI/UX Concept — SiJAR

| Field | Value |
|---|---|
| Design system | Tailwind CSS 4 + komponen lokal bergaya shadcn/ui, layout admin terinspirasi TailAdmin |
| Icons | `lucide-react` |
| Font | System UI / Geist (fallback) |
| Baseline | Mobile-first untuk guru, desktop-first untuk Admin/Waka |
| Bahasa | Indonesia formal tetapi hangat |

---

## 1. Prinsip Desain

1. **Satu layar, satu tugas.** Form jurnal + absensi selesai pada satu halaman tanpa pindah route.
2. **Hadir adalah default.** Guru hanya menandai pengecualian.
3. **Status terbaca tanpa membaca.** Warna + ikon + teks, bukan warna saja.
4. **Aksi berisiko butuh pratinjau/konfirmasi.** Promosi, hapus master data, hapus jadwal.
5. **Aksesibel sejak awal.** Kontras AA, label eksplisit, fokus terlihat, target tap ≥ 44 px.
6. **Feedback segera.** Setiap aksi punya state loading, sukses, dan error.
7. **Mobile dulu untuk guru.** Form jurnal harus nyaman di layar 360 px.

---

## 1.1 Brand Identity

- **Nama produk:** SiJAR — Sistem Informasi Akademik Sekolah.
- **Konsep logo:** monogram **S** putih yang menyatu dengan bentuk buku terbuka di atas tile indigo bergradien. Buku melambangkan jurnal mengajar, sedangkan monogram menguatkan inisial SiJAR.
- **Warna logo:** gradien `#6366F1` → `#4F46E5` → `#3730A3` dengan mark putih.
- **Varian aset:** app icon, mark transparan, mark mono, dan lockup horizontal di `public/brand/`.
- **Implementasi UI:** komponen `LogoMark` dan `Logo` di `components/domain/logo.tsx`; dipakai pada sidebar (`app-shell`) dan halaman login.
- **Favicon dan PWA:** `app/icon.svg`, `app/favicon.ico`, `app/apple-icon.png`, ikon PWA di `public/icons/` (192, 512, maskable 512), serta `app/manifest.ts`.
- **Ukuran minimum:** 24 px untuk mark digital, 12 mm untuk cetak.
- **Clear space:** minimal 25% tinggi mark pada semua sisi.
- **Latar:** gunakan app icon penuh pada latar terang maupun gelap; gunakan varian mono untuk satu warna atau watermark.
- **Jangan:** meregangkan, memutar, mengganti warna mark, atau menambahkan bayangan pada mark.

---

## 2. Design Token

### Warna

| Token | Nilai | Pemakaian |
|---|---|---|
| `primary` | `#4F46E5` | Aksi utama, nav aktif |
| `primary-hover` | `#4338CA` | Hover |
| `primary-soft` | `#EEF2FF` | Background nav aktif |
| `success` | `#16A34A` | Hadir, aman |
| `success-soft` | `#DCFCE7` | Badge hadir |
| `warning` | `#D97706` | Sakit, peringatan |
| `warning-soft` | `#FEF3C7` | Badge sakit |
| `danger` | `#DC2626` | Alpa, hapus, error |
| `danger-soft` | `#FEE2E2` | Badge alpa |
| `info` | `#0284C7` | Izin |
| `info-soft` | `#E0F2FE` | Badge izin |
| `neutral-*` | Tailwind slate | Background, border, teks |
| `surface` | `#FFFFFF` | Kartu |
| `canvas` | `#F8FAFC` | Background halaman |

### Tipografi

| Token | Ukuran | Penggunaan |
|---|---|---|
| `text-xs` | 12 px | Metadata, badge |
| `text-sm` | 14 px | Tabel, helper |
| `text-base` | 16 px | Body, input |
| `text-lg` | 18 px | Judul kartu |
| `text-xl` | 20 px | Section header |
| `text-2xl` | 24 px | Page title |

### Spacing, radius, shadow

- Spacing kelipatan 4: 4, 8, 12, 16, 24, 32, 48.
- Radius: `sm 6px`, `md 8px`, `lg 8px` untuk tombol/input, `2xl 16px` untuk kartu, `full` untuk pill.
- Shadow kartu: `0 1px 3px rgba(16,24,40,.05)`.
- Container konten maksimum 1600 px; padding halaman 12 px mobile / 16 px tablet / 24 px desktop.

---

## 3. Information Architecture

```text
/login

/dashboard                    ← redirect/isi sesuai role
├── guru: ringkasan jadwal hari ini
├── waka: coverage hari ini + aksi cepat
└── admin: ringkasan data + coverage

Guru
├── /dashboard                jadwal hari ini + tautan kalender
├── /jadwal                   kalender baris per hari milik sendiri
├── /jurnal                   riwayat jurnal milik sendiri
├── /jurnal/isi/[scheduleId]?date=YYYY-MM-DD
├── /jurnal/[id]              detail
├── /nilai                    daftar kelas-mapel yang diajar + progres
├── /nilai/[classId]/[subjectId]?semesterId=...  asesmen + rekap + finalisasi
├── /nilai/asesmen/[assessmentId]                grid input nilai
└── /rekap/absensi

Admin
├── /admin/tahun-ajaran
├── /admin/jurusan
├── /admin/kelas
├── /admin/mapel
├── /admin/guru
├── /admin/siswa
├── /admin/enrollment
├── /jadwal                   kalender + kelola jadwal
├── /jadwal/jam               hari aktif + susunan jam per hari
├── /jadwal/generate          readiness + pratinjau/commit generator
├── /kurikulum                JP mapel per kelas + pembagian guru
├── /kalender-akademik        event libur/ujian/kegiatan
├── /jurnal                   monitoring semua jurnal
├── /nilai                    semua kelas-mapel
├── /nilai/skema              skema bobot per semester + mapel
├── /nilai/kategori           kategori asesmen
├── /rekap/absensi
├── /promosi
└── /audit

Waka Kurikulum
├── /dashboard
├── /jadwal                   kalender + kelola jadwal
├── /jadwal/jam               hari aktif + susunan jam per hari
├── /jadwal/generate          readiness + pratinjau/commit generator
├── /kurikulum                JP mapel per kelas + pembagian guru
├── /kalender-akademik        event libur/ujian/kegiatan
├── /guru-mapel               mapping guru–mapel
├── /jurnal                   monitoring
├── /nilai                    semua kelas-mapel + finalisasi
├── /nilai/skema              skema bobot per semester + mapel
├── /nilai/kategori           kategori asesmen
├── /rekap/absensi
├── /promosi                  pratinjau (tanpa commit)
└── /audit                    read-only
```

Navigasi:
- **Desktop:** sidebar putih 288 px (dapat diringkas menjadi 80 px) + top bar 72 px berisi judul halaman dan user menu.
- **Mobile:** top bar dengan tombol menu; sidebar menjadi drawer berisi navigasi dan tombol keluar.
- Top bar sengaja tanpa pencarian global, pengalih tema, dan notifikasi agar fokus pada navigasi utama.
- Grup navigasi Kurikulum dan Data Master dapat dilipat; item nav difilter berdasarkan role/permission.
- Item aktif memakai latar indigo lembut dengan ikon dan teks indigo.
- Setiap item menu menampilkan tooltip singkat (`title`) tentang fungsinya; di top bar tersedia ikon bantuan (?) yang membuka popover **Cara kerja halaman ini** untuk halaman yang sedang dibuka.

---

## 4. Alur Kunci

### 4.1 Dashboard Guru

```text
Senin, 26 Okt 2026
┌─────────────────────────────────────┐
│ 07:30–09:00   [BELUM DIISI]         │
│ Matematika · X IPA 1                │
│ [Isi Jurnal →]                      │
└─────────────────────────────────────┘
┌─────────────────────────────────────┐
│ 09:15–10:45   [SUDAH DIISI ✓]       │
│ Matematika · XI IPS 2               │
│ [Lihat Jurnal]                      │
└─────────────────────────────────────┘
```

- Jika kosong: “Belum ada jadwal hari ini. Selamat beristirahat.”
- Tombol utama minimal tinggi 44 px.
- Banner ringan jika ada jadwal belum diisi pada hari sebelumnya? (P2; belum).

### 4.2 Form Jurnal + Absensi

Struktur:

```text
← Jurnal — Matematika · X IPA 1
  Senin, 26 Okt 2026 · 07:30–09:00

Materi *
[________________________________]

Aktivitas *
[ Ceramah / Diskusi / Praktik / ... ]

Catatan (opsional)
[________________________________]

Absensi Siswa (32)
Semua hadir. Ubah status hanya untuk siswa yang tidak hadir.
[ringkasan: 3 tidak hadir (1 sakit, 2 alpa)]

┌───────────────────────────────────┐
│ A  Ahmad Fauzi        [Hadir ▾]   │
│ B  Budi Santoso       [Alpa  ▾]   │
│ C  Citra Dewi         [Sakit ▾]   │
└───────────────────────────────────┘

[ Batalkan ]            [ Simpan Jurnal ]
```

Interaksi:
- Setiap baris siswa memiliki `<select>` status: Hadir, Sakit, Izin, Alpa, Dispensasi.
- Baris dengan status tidak hadir mendapat aksen kiri + badge berwarna.
- Ringkasan dihitung langsung di client.
- Catatan opsional per siswa muncul saat status bukan Hadir (input teks).
- Submit mengirim semua status; server hanya menyimpan yang tidak hadir.
- Jika jurnal sudah ada, form dalam mode edit dan field terisi.
- Konfirmasi ringan sebelum simpan jika ada siswa tidak hadir; server tetap memvalidasi.

### 4.3 Detail Jurnal

- Header: mapel, kelas, tanggal, jam, guru.
- Blok materi, aktivitas, catatan.
- Statistik: hadir, sakit, izin, alpa, dispensasi.
- Tabel siswa dengan status.
- Tombol Edit (owner/Admin).

### 4.4 Monitoring Waka/Admin

```text
Monitoring Jurnal · [tanggal]
┌──────────┬──────────┬──────────┬──────────────┐
│ 42 slot  │ 38 diisi │ 4 belum  │ Coverage 90% │
└──────────┴──────────┴──────────┴──────────────┘
[progress bar]

Belum diisi:
• Pak Andi — Fisika · XI IPA 2 (07:30)
• Bu Rina — Biologi · X IPA 3 (09:15)

Filter: [Kelas] [Mapel] [Guru]
```

- Data dihitung untuk tanggal dan semester yang dipilih.
- Waka/Admin dapat membuka detail jurnal yang sudah diisi.

### 4.4a Kalender Jadwal Mengajar

Kalender memakai **satu baris per hari aktif**. Setiap hari memiliki susunan jamnya sendiri, sehingga Jumat dapat lebih pendek daripada Senin.

**Desktop/tablet (≥ 1024 px)**

```text
Kalender Mingguan · Ganjil 2026/2027
┌─ Senin · 8 jadwal ──────────────────────────────┐
│ Jam1  Jam2  Jam3  Istirahat  Jam4  ...           │
│ [MTK ] [MTK] [BIN]           [IPA]              │
└──────────────────────────────────────────────────┘
┌─ Selasa · 6 jadwal ─────────────────────────────┐
│ ...                                              │
└──────────────────────────────────────────────────┘
```

- Setiap baris hari menampilkan chip istirahat/sholat pada header, lalu grid jam pelajaran hari tersebut.
- Blok jadwal memuat mapel, kelas, guru (untuk Waka/Admin) atau kelas (untuk guru), rentang jam, dan ruang.
- Warna blok mapel berbeda per mapel agar mudah dipindai; teks tetap menjadi informasi utama.
- Admin/Waka melihat satu kelas atau satu guru pada satu waktu melalui pemilih **Kalender untuk** (default kelas pertama); guru melihat jadwalnya sendiri.
- Hari tanpa jam menampilkan pesan dan tautan ke pengaturan jam.

**Mobile (< 1024 px)**

- Tab hari dapat digeser: `Sen · Sel · Rab · Kam · Jum · Sab`, masing-masing menampilkan jumlah jadwal.
- Satu hari ditampilkan sebagai baris yang sama dengan desktop, dapat digeser horizontal.

**Editor Jadwal Interaktif (Admin/Waka)**

- Menggantikan tabel daftar sebagai jalur edit utama. Tabel **Daftar Jadwal** tetap tersedia sebagai daftar audit.
- Layout workspace: toolbar semester + toggle **Per Kelas / Per Guru**, Undo/Redo, indikator perubahan belum disimpan, Batalkan, dan **Simpan Perubahan**; sidebar daftar kelas (coverage %, slot kosong) atau daftar guru (total JP, overload); grid mingguan interaktif; panel inspector kanan.
- Metrik ringkas live: JP terjadwal, kapasitas, coverage %, jumlah guru overload, dan jumlah temuan.
- **Pindah**: klik blok → Pindah → klik slot kosong tujuan; slot valid disorot hijau, konflik ditolak dengan alasan. Drag-and-drop blok ke slot kosong juga didukung di desktop.
- **Tukar**: pilih blok A → Tukar → klik blok B dengan durasi JP sama; kedua sisi divalidasi atomik. Durasi berbeda diarahkan ke Pindah/Ubah JP.
- **Edit JP**: inspector mengubah mapel/guru/kelas/hari/jam mulai/durasi JP/ruang dengan validasi langsung. Blok dapat **dipecah** pada titik JP tertentu dan **digabung** dengan blok bersebelahan dari mapel/guru/kelas yang sama; blok dapat dihapus.
- **Tambah**: klik slot kosong membuka form tambah di inspector dengan hari/jam/kelas terisi otomatis.
- Perubahan ditahan sebagai draft lokal (staged) dengan Undo/Redo dan peringatan perubahan belum disimpan; semua operasi disimpan sekaligus dalam satu transaksi server (create/update/delete + audit per jadwal) dan divalidasi ulang untuk bentrok guru/kelas, hari aktif, jam tersedia, serta mapping guru–mapel.
- Panel **Perlu Perhatian** menghitung live: bentrok guru/kelas, slot kosong per kelas, guru melebihi kapasitas minggu, JP target per assignment, ketidaksesuaian pola sesi Global/Override vs pola aktual, dan jadwal di luar pembagian kurikulum. Klik temuan memfokuskan kelas/guru terkait.
- Setelah commit draft dari `/jadwal/generate`, pengguna diarahkan ke `/jadwal?semesterId=...` untuk langsung melakukan edit lanjutan.

**Kosongkan jadwal semester (Admin/Waka)**

- Tombol **Kosongkan Jadwal** di header `/jadwal` (muncul jika semester terpilih memiliki jadwal aktif) membuka konfirmasi dan menghapus seluruh jadwal aktif semester tersebut sekaligus (soft delete) agar dapat digenerate ulang.
- Operasi ditolak seluruhnya jika ada jadwal yang sudah memiliki jurnal; pesan menjelaskan jumlah jadwal ber-jurnal. Audit `schedule.delete_all` dicatat.

**Salin jadwal dan jam (Admin/Waka)**

- Tombol **Salin Jadwal** di header `/jadwal` membuka modal.
- Admin/Waka memilih semester sumber dari daftar semester yang lebih awal; default semester terdekat sebelumnya.
- Checkbox **Salin jadwal mengajar** aktif secara default. Checkbox **Salin susunan jam pelajaran** aktif jika semester tujuan belum punya jam; jika sudah ada, pilihan dinonaktifkan dan jam tidak disalin.
- Kelas dipetakan mengikuti kenaikan tingkat atau aturan promosi. Pesan modal mengingatkan agar promosi kelas dijalankan lebih dulu.
- Hasil ditampilkan lewat toast: jumlah jam dan jadwal yang disalin, jumlah yang dilewati, serta alasan ringkas (kelas tanpa padanan, bentrok, jam tidak tersedia, atau guru-mapel belum dipetakan).
- Operasi tidak menghapus data tujuan dan hanya menambah data yang belum bentrok.

**Hari aktif & susunan jam (Admin/Waka)**

- Halaman `/jadwal/jam`: pilih semester, atur panel **Hari Aktif** (checkbox Senin–Minggu), lalu pilih tab hari.
- Jika semester belum punya jam sama sekali, header menampilkan **Salin Jam dari Semester Lain** (sumber = semester lebih awal yang punya jam); operasi menyalin seluruh `time_slots` sekaligus.
- CRUD entri `LESSON`, `BREAK`, `PRAYER` per hari. Form memuat nama, jenis, nomor jam pelajaran (wajib untuk `LESSON`), jam mulai, dan jam selesai.
- Jika hari aktif belum punya jam, tersedia **Gunakan Contoh Jam** dan **Salin dari Hari Lain**.
- Jam tidak boleh overlap pada hari yang sama. Nomor jam pelajaran unik per hari per semester.
- Hari yang sudah memiliki jadwal tidak dapat dinonaktifkan.

### 4.4b Kurikulum Kelas (Admin/Waka)

- Filter tahun ajaran dan kelas.
- Kartu ringkasan: total JP kelas, kapasitas minggu, sisa kapasitas.
- Tabel mapel: nama mapel, JP/minggu, daftar guru + JP + sumber pola sesi (override manual, opsi global, atau fleksibel), status cocok/tidak.
- Kartu **Pola Sesi Global** (`#pola-sesi`): daftar dikelompokkan per JP guru (mis. satu baris 6 JP berisi `3+3`, `4+2`, `2+2+2` sesuai urutan prioritas dari kiri). Modal tambah/ubah mengisi JP sekali dan menerima banyak pola sekaligus melalui textarea satu pola per baris; urutan baris menjadi `sort_order` preferensi. Modal ubah mengganti seluruh opsi untuk JP tersebut secara atomik, dan hapus menghapus semua opsi JP. Total ukuran sesi tiap pola wajib sama dengan JP guru. Jika JP belum punya pola, generator fallback fleksibel.
- Modal **Tambah Mapel** bersifat massal: cari mapel, centang beberapa mapel sekaligus, atur JP per baris (isian cepat berlaku untuk semua mapel terpilih), lalu simpan. Mapel yang sudah ada di kelas dilewati otomatis. Pola sesi diatur setelah mapel ditambahkan.
- Modal **Ubah JP & Guru** menampilkan input JP mapel, lalu tiap guru memiliki input JP/minggu dan input sesi opsional (mis. `4,2`) untuk override; total JP guru harus sama dengan JP mapel dan total override harus sama dengan JP guru, sehingga JP dapat diturunkan asalkan pembagian guru ikut disesuaikan dalam satu simpan. Sesi kosong berarti mengikuti Pola Sesi Global sesuai JP guru; bila JP belum punya pola global, jadwal dibuat fleksibel. Bila belum ada guru terpetakan dan belum ada pembagian guru, JP mapel dapat diubah tanpa pembagian guru.
- Modal **Import Excel** mengunggah template `.xlsx` berisi kolom Kelas, Kode Mapel, Nama Mapel, dan JP per Minggu untuk semua kelas pada tahun ajaran terpilih; tersedia tautan unduh template. Baris kelas+mapel yang sama dijumlahkan, mapel baru tidak dibuat otomatis, dan import dibatalkan seluruhnya bila ada baris tidak valid. Pembagian sesi per guru diatur setelah import.
- Aksi **Hapus** menghapus mapel dari kelas terpilih beserta pembagian gurunya.
- Peringatan bila total JP kelas tidak sama dengan kapasitas semester (kurang atau melebihi) yang diturunkan dari slot `LESSON` di `/jadwal/jam`.

### 4.4c Generate Jadwal (Admin/Waka)

- Pilih semester.
- Kartu readiness: hari aktif & JP per hari (dari `/jadwal/jam`), kapasitas, jumlah mapel kelas dan pembagian guru, daftar peringatan/error.
- Tabel **Total JP Kelas vs Kapasitas /jadwal/jam**: per kelas menampilkan JP terbagi, kapasitas, dan status **Penuh / Kurang X JP / Kelebihan X JP**.
- Bila kapasitas minggu 0 JP (jam belum diatur), readiness menampilkan error dengan tautan **Atur / salin jam pelajaran** ke `/jadwal/jam`.
- Bila total JP kelas kurang dari kapasitas, readiness menampilkan error dengan tautan **Atur JP di Kurikulum Kelas** ke `/kurikulum`; generate ditolak sampai total JP sama dengan kapasitas.
- Form opsi: batas JP berurutan (default 2, dipakai sebagai fallback untuk guru tanpa pola sesi), jumlah percobaan heuristik (default 24), dan batas waktu solver CP-SAT (default 20 detik, hanya dipakai bila hasil cepat masih menyisakan slot kosong).
- Tombol **Buat Pratinjau** menghasilkan draft; nonaktif selama readiness masih memiliki error (mis. total JP kelas belum sama dengan kapasitas atau beban guru kurang). Bila heuristik dan CP-SAT tidak dapat mengisi seluruh slot, generate ditolak, tidak menyimpan draft, dan menampilkan status solver (`INFEASIBLE`/`UNKNOWN`/`ERROR`) beserta alasan spesifik; untuk `INFEASIBLE` dengan sesi strict, sistem menampilkan hasil diagnosa relaksasi sesi. Pesan kegagalan terakhir disimpan per semester dan ditampilkan sebagai alert **Error terakhir generate** (pesan, waktu, user, opsi) di halaman `/jadwal/generate` sampai generate berikutnya berhasil, sehingga tetap dapat dibaca setelah toast hilang.
- Pratinjau menampilkan statistik, status solver (`HEURISTIC`/`OPTIMAL`/`FEASIBLE`), **Analitik Pola Sesi Terpilih**, dan kartu blok jadwal per kelas lalu per hari (semua kelas terbuka). Analitik pola memuat metrik ringkas (assignment, total JP, total pertemuan, rata-rata JP/sesi, sumber Global/Override), distribusi frekuensi tiap pola, tabel ringkasan per kelas (mapel, JP, sesi, pola dominan, override), serta detail per kelas yang dapat dibuka untuk melihat mapel, guru, JP, pola, jumlah sesi, dan sumber pola. Tiap hari menampilkan `X/Y JP` sesuai jumlah slot `LESSON` hari itu; draft lama yang belum penuh tetap menampilkan daftar **Jam kosong**.
- Tombol **Commit ke Jadwal** hanya tampil untuk draft dengan coverage penuh; draft yang masih memiliki slot kosong menampilkan peringatan dan tombol commit dinonaktifkan. Tombol **Batalkan** selalu tersedia.
- Riwayat run per semester dengan status dan tautan lihat; run `DRAFT`/`CANCELLED` dapat dihapus, run `COMMITTED` tidak menampilkan aksi hapus.

### 4.4d Kalender Akademik (Admin/Waka)

- Filter semester dan bulan.
- Tabel event: nama, jenis, rentang tanggal, pengaruh monitoring, catatan.
- Modal tambah/ubah: nama, jenis (`HOLIDAY`/`EXAM`/`EVENT`/`OTHER`), tanggal mulai/selesai, checkbox mengecualikan jurnal, catatan.
- Validasi rentang di dalam semester dan tidak overlap.
- Di dashboard dan monitoring `/jurnal`, tanggal libur menampilkan banner **“Hari libur: <nama>”**, coverage tidak dihitung, dan daftar “belum diisi” disembunyikan.
- Aksi cepat **Tandai Libur** pada monitoring menampilkan peringatan jumlah jurnal existing; jurnal tidak dihapus.

### 4.5 Rekap Absensi

- Filter bar: dari, sampai, kelas, mapel.
- Ringkasan total ketidakhadiran.
- Tabel: siswa, NISN, kelas, sakit, izin, alpa, dispensasi, total.
- Tombol “Export Excel” menghasilkan file `.xlsx` sesuai filter dengan sheet:
  - **Ringkasan** — ikhtisar metrik, rincian status, kelas dan siswa dengan kehadiran terendah.
  - **Rekap per Kelas** — sesi, siswa-sesi, hadir, per status, persentase kehadiran/ketidakhadiran, risiko.
  - **Rekap per Mapel** — agregat per mata pelajaran.
  - **Rekap Kelas-Mapel** — kombinasi kelas dan mapel untuk analisis silang.
  - **Detail Siswa** — seluruh siswa aktif, termasuk yang selalu hadir, dengan persentase dan tingkat risiko.
  - **Rekap Siswa-Mapel** — satu baris per siswa per mata pelajaran, untuk melihat mapel mana yang paling banyak menyebabkan ketidakhadiran pada siswa tertentu.
  - **Metodologi** — definisi metrik, asumsi, dan keterbatasan.
- Persentase kehadiran dihitung dari sesi jurnal × siswa aktif; lihat sheet Metodologi.
- Guru dibatasi pada kelas/mapel yang diajar.

### 4.6 Alur Naik Kelas

**Step 1 — Pilih tahun asal & tujuan**

```text
Dari: [2025/2026]    Ke: [2026/2027]
[ Tampilkan Pratinjau ]
```

**Step 2 — Pratinjau**

```text
Kelas Asal     Aksi       Kelas Tujuan    Siswa
X IPA 1        Promote    XI IPA 1        32
XI IPA 1       Promote    XII IPA 1       30
XII IPA 1      Graduate   —               28

Ringkasan: 62 promote · 30 graduate
Konflik: 0
[ ← Kembali ] [ Commit Promosi ]
```

- Mapping kelas dibuat otomatis dari aturan yang tersimpan atau tingkat kelas (grade + 1, section sama bila tersedia).
- Commit hanya untuk Admin.
- Waka dapat melihat pratinjau.
- Setelah commit: halaman hasil + tombol “Batalkan Batch” jika tahun tujuan belum aktif.
- Override per siswa direncanakan P1; saat ini aksi mengikuti mapping per kelas.

### 4.7 Master Data

Pola halaman konsisten:
1. Judul + deskripsi + tombol “Tambah”.
2. Bar filter: pencarian teks, filter kontekstual (tahun ajaran, jurusan, kelas, mapel, status), tombol **Terapkan** dan **Reset**.
3. Ringkasan jumlah data, sorting per kolom (klik judul kolom), grouping bila relevan, pagination server-side, dan pilihan 10/20/50/100 baris per halaman.
4. Tabel dengan menu aksi; pilihan **Ubah**, **Reset Password** (khusus guru), **Nonaktifkan/Aktifkan**, dan **Hapus**.
5. Aksi **Reset Password** guru memakai konfirmasi; password direset ke `test1234` dan dicatat di audit log.
6. Form tambah/edit tampil di modal popup di atas daftar; modal menutup otomatis setelah berhasil.
7. Konfirmasi Nonaktifkan/Hapus memakai modal konfirmasi dengan nama entitas; Hapus permanen memakai teks peringatan yang lebih tegas.

Filter, sorting, dan pagination disimpan di query string agar dapat di-bookmark dan tidak hilang saat refresh. Pencarian dan filter dijalankan di server; halaman tidak menarik seluruh isi tabel.

Tabel yang tidak memakai pagination tetapi barisnya berpotensi panjang (misalnya daftar kehadiran jurnal, rekap nilai per kelas, input nilai per asesmen, daftar kelas-mapel, kurikulum, kalender akademik, dan pratinjau promosi) memakai tinggi maksimum `65vh` dengan scroll vertikal internal dan header sticky agar judul kolom tetap terlihat. Tabel master yang sudah dipaginasi tidak memakai max-height untuk menghindari nested scroll dan menjaga baris terpilih pada aksi massal tetap terlihat.

**Nonaktifkan** hanya mengubah `is_active` dan tidak menyembunyikan baris dari filter status; baris nonaktif menampilkan aksi **Aktifkan**. **Hapus** adalah hard delete dan hanya berhasil bila data belum punya relasi; jika masih dipakai, tampil pesan yang menyarankan Nonaktifkan. Jurnal, absensi, dan nilai final tidak memiliki aksi Hapus permanen.

Master siswa menyediakan seleksi massal: centang beberapa baris, pilih **Aktif** atau **Nonaktif**, lalu terapkan lewat tombol konfirmasi. Aksi massal hanya berlaku untuk baris pada halaman aktif. Status akun siswa dan status enrollment ditampilkan pada kolom terpisah agar tidak tertukar.

### 4.7a Enrollment

**Tambah massal**

```text
Enrollment Massal
Kelas: [X IPA 1]   Status: [Aktif]
Cari siswa: [ nama / NISN ]
12 siswa dipilih · 40 siswa tersedia     [Pilih semua hasil] [Bersihkan]
┌──────────────────────────────────────────────────────────┐
│ [x] Budi Santoso     0012345678        Belum terdaftar   │
│ [ ] Siti Aminah      0012345679        Belum terdaftar   │
│ [ ] Andi Pratama     0012345680        Terdaftar · X IPA 2 │
└──────────────────────────────────────────────────────────┘
Siswa yang sudah terdaftar pada tahun ajaran ini dilewati.
```

- Modal besar, daftar siswa dapat dicari, dipaginasi 50 baris per halaman, dan digulir.
- Siswa yang sudah terdaftar ditandai dan tidak dapat dipilih.
- Hasil ditampilkan lewat toast: jumlah dibuat, diaktifkan kembali, dan dilewati.
- Daftar enrollment memiliki filter tahun ajaran, pencarian nama/NISN, filter kelas/status, sorting, pagination, dan per-page.

**Ubah, pindah kelas, dan ubah status**

- Aksi **Ubah** per baris membuka modal kelas + status untuk enrollment tahun berjalan.
- Centang beberapa baris lalu pilih kelas tujuan untuk **pindah kelas massal**.
- Centang beberapa baris lalu pilih status untuk **ubah status massal**.
- Pindah kelas hanya berlaku dalam tahun ajaran yang sama; perubahan dicatat sebagai update enrollment, bukan enrollment baru.
- Kenaikan ke tahun ajaran berikutnya tetap melalui `/promosi`.

### 4.7b Import Siswa dari Excel

- Tombol **Import Excel** di header `/admin/siswa` membuka modal berisi ringkasan cara pakai, tombol **Unduh Template Excel**, dan input file.
- Template mengikuti tahun ajaran yang sedang dipilih pada filter. Link unduhan menyertakan `?year=<id>`.
- Template `.xlsx` memiliki sheet **Siswa** (kolom NISN, Nama Lengkap, Jenis Kelamin, Tanggal Lahir, Kelas), sheet **Kelas** (daftar nama kelas valid), dan sheet **Petunjuk**.
- Kolom NISN disimpan sebagai teks; Jenis Kelamin memakai validasi daftar `L/P`; Tanggal Lahir opsional format `YYYY-MM-DD`; Kelas opsional dan memakai validasi daftar dari sheet **Kelas**.
- Saat submit, file divalidasi penuh. Jika ada baris bermasalah atau nama kelas tidak cocok, import dibatalkan dan toast menampilkan nomor baris beserta penyebabnya.
- Jika valid, import membuat siswa sekaligus enrollment pada tahun ajaran terpilih dalam satu transaksi. Toast menampilkan jumlah siswa baru, jumlah enrollment yang dibuat, dan jumlah NISN yang dilewati pembuatannya karena sudah terdaftar.
- Jika kolom Kelas kosong, siswa hanya dibuat tanpa enrollment dan penempatan diatur melalui **Enrollment**.
- Batas: file `.xlsx` maksimal 5 MB dan 5000 baris data.

**Mapping guru–mapel**

- Daftar mapping memiliki pencarian guru/mapel, filter guru/mapel, sorting, dan pagination.
- **Mapping Massal** memilih satu guru dan beberapa mapel sekaligus; mapping yang sudah ada dilewati.

### 4.8 Ubah Password

- User menu di top bar (dan footer drawer mobile) memiliki tautan **Ubah Password** ke `/akun/password`.
- Halaman berisi satu card **Keamanan Akun**: password saat ini, password baru, dan konfirmasi password baru.
- Setiap field password memiliki tombol ikon mata untuk menampilkan/menyembunyikan isi field.
- Password baru minimal 8 karakter dan harus berbeda dari password saat ini.
- Berhasil mengubah password menampilkan toast sukses; tidak memaksa logout, tetapi login berikutnya wajib memakai password baru.
- Password saat ini salah ditampilkan sebagai pesan error pada form tanpa membocorkan detail hash.

### 4.9 Penilaian Siswa

**Daftar nilai (`/nilai`)**

- Filter semester; guru melihat kelas-mapel dari jadwalnya, Admin/Waka melihat semua.
- Tabel: kelas, mapel, guru, jumlah asesmen, jumlah siswa, status finalisasi, tombol **Buka Nilai**.
- Stat card: jumlah kelas-mapel, asesmen, dan kelas-mapel yang sudah final.
- Aksi cepat ke **Skema Nilai** dan **Kategori** sesuai permission.

**Detail kelas-mapel (`/nilai/[classId]/[subjectId]`)**

- Header: mapel + kelas + semester/tahun ajaran.
- Stat card: siswa aktif, jumlah asesmen, nilai lengkap, status rapor.
- Card skema: bobot absensi/formatif/sumatif, kebijakan absensi, pembulatan.
- Tabel asesmen: mode (Formatif/Sumatif), kategori + judul, tanggal, maks, bobot, progres `terisi/siswa`, status, aksi input/ubah/hapus.
- Form asesmen: pilih mode terlebih dahulu; dropdown kategori hanya menampilkan kategori dengan mode yang sama. Kategori tanpa mode tidak ada.
- Tabel rekap siswa: formatif, sumatif, absensi, nilai akhir, status, dan komponen yang belum lengkap.
- Card finalisasi: blokir jika belum lengkap; tombol Finalisasi → Kunci → Unlock (Admin + alasan).
- Setelah status `FINAL`/`LOCKED`, header menampilkan tombol **Unduh Nilai Akhir** untuk mengunduh daftar nilai akhir `.xlsx` dari snapshot `final_grades`. Tombol tidak muncul saat masih `DRAFT`.

**Rekap nilai per kelas (`/nilai/rekap`)**

- Untuk input rapor eksternal: matriks **baris = siswa aktif, kolom = mapel** sesuai kurikulum kelas.
- Filter semester dan kelas. Admin/Waka dapat memilih semua kelas; wali kelas hanya kelasnya; guru mapel tidak memakai halaman ini (tetap unduh per mapel).
- Nilai diambil dari snapshot `final_grades` (`FINAL`/`LOCKED`); sel belum final ditandai kuning dan dihitung sebagai mapel belum lengkap.
- Tombol **Unduh Excel** menghasilkan tiga sheet: **Rekap Nilai** (nilai akhir per mapel), **Status Finalisasi** (status per siswa-mapel), dan **Detail Komponen** (formatif, sumatif, absensi, nilai akhir, bobot).
- Export boleh dilakukan walau sebagian mapel belum final, disertai banner peringatan kelengkapan.

**Grid nilai (`/nilai/asesmen/[assessmentId]`)**

- Satu baris per siswa; input nilai 0..max dan catatan opsional.
- Status per siswa terisi/kosong; form native + Server Action.
- Mode baca jika asesmen sudah final/terkunci atau pengguna tidak berhak.

**Skema (`/nilai/skema`)**

- Filter semester; tabel mapel dengan bobot absensi/formatif/sumatif, kebijakan, status default/tersimpan.
- Modal per mapel: tiga bobot (total 100%), kebijakan absensi, pembulatan, KKTP.
- Peringatan kebijakan absensi: default hanya alpa yang mengurangi; sakit/izin/dispensasi tidak menurunkan nilai akademik.

**Kategori (`/nilai/kategori`)**

- Tabel kategori: nama, mode (Formatif/Sumatif), urutan, status.
- Modal tambah/ubah: mode wajib dipilih; hanya Formatif atau Sumatif.
- Nama kategori unik per mode, jadi “Praktik” boleh ada untuk Formatif dan Sumatif.
- Nonaktifkan kategori tanpa menghapus asesmen lama; kategori nonaktif dapat diaktifkan kembali. Hapus permanen hanya untuk kategori yang belum dipakai asesmen.

---

## 5. Komponen Inventory

| Komponen | Lokasi | Fungsi |
|---|---|---|
| `AppShell` | `components/domain/app-shell.tsx` | Sidebar lipat, top bar, mobile drawer, user menu |
| `PageHeader` | `components/ui/page-header.tsx` | Judul, deskripsi, aksi kanan |
| `Card` | `components/ui/card.tsx` | Container konten |
| `Button` | `components/ui/button.tsx` | Varian primary, secondary, ghost, danger |
| `Input`, `Textarea`, `Select` | `components/ui/form.tsx` | Form primitives dengan label/error |
| `PasswordInput` | `components/ui/form.tsx` | Input password dengan toggle tampil/sembunyi |
| `Badge` / `StatusPill` | `components/ui/badge.tsx` | Status berwarna + teks |
| `Table` | `components/ui/table.tsx` | Tabel data responsive; `TableGroupRow` untuk grouping; `containerClassName` + `TABLE_SCROLL_CLASS` untuk max-height, `TableHeader sticky` untuk header tetap |
| `FilterBar` | `components/ui/filter-bar.tsx` | Bar filter GET dengan tombol Terapkan/Reset |
| `SearchField` | `components/ui/search-field.tsx` | Input pencarian dengan ikon |
| `SortableHead` | `components/ui/sortable-head.tsx` | Judul kolom sorting untuk tabel |
| `SortLinks` | `components/ui/sort-links.tsx` | Sorting ringkas untuk tabel yang dikelola client (enrollment) |
| `Pagination` | `components/ui/pagination.tsx` | Ringkasan data, per-page, dan navigasi halaman |
| `EmptyState` | `components/ui/empty-state.tsx` | Data kosong + CTA |
| `Alert` | `components/ui/alert.tsx` | Info, warning, error |
| `SubmitButton` | `components/ui/submit-button.tsx` | Pending state dengan `useFormStatus` |
| `NavigationSubmitButton` | `components/ui/navigation-submit-button.tsx` | Pending state untuk form navigasi `method="get"` |
| `ToastProvider` / `FlashToast` | `components/ui/toast.tsx`, `flash-toast.tsx` | Notifikasi global sukses/gagal dari flash URL, tampil di pojok kanan atas (di bawah header) |
| `Modal` | `components/ui/modal.tsx` | Overlay portal `z-50` dengan backdrop, Escape, focus trap, dan restore focus; selalu di bawah toast |
| `ModalForm` | `components/ui/modal-form.tsx` | Bungkus `ActionForm` untuk tambah/edit dalam modal |
| `HelpPopover` | `components/ui/help-popover.tsx` | Popover bantuan "Cara kerja halaman ini" di top bar |
| `ConfirmSubmit` | `components/ui/confirm-submit.tsx` | Tombol aksi berisiko + modal konfirmasi |
| `ScheduleCard` | `components/domain/schedule-card.tsx` | Kartu jadwal guru |
| `TeachingCalendar` | `components/domain/teaching-calendar.tsx` | Kalender baris per hari; tiap hari memakai jam sendiri |
| `CurriculumTable` | halaman kurikulum | JP mapel kelas + pembagian guru |
| `GeneratePreview` | halaman generate | Readiness, kartu draft per kelas, slot gagal, commit/cancel |
| `AcademicCalendarTable` | halaman kalender akademik | Event libur/ujian/kegiatan |
| `AttendanceForm` | `components/domain/attendance-form.tsx` | Form jurnal + absensi client-side |
| `BulkEnrollmentForm` | `components/domain/bulk-enrollment-form.tsx` | Checklist siswa + pencarian untuk enrollment massal |
| `EnrollmentTable` | `components/domain/enrollment-table.tsx` | Tabel enrollment, ubah/pindah kelas, seleksi massal |
| `StudentTable` | `components/domain/student-table.tsx` | Tabel siswa, edit/nonaktifkan/hapus, seleksi massal status aktif |
| `JournalTable` | halaman jurnal | Daftar/riwayat jurnal |
| `PromotionPreview` | halaman promosi | Ringkasan mapping + commit |
| `GradingScopeTable` | halaman `/nilai` | Daftar kelas-mapel + progres + status final |
| `AssessmentFields` | `components/domain/assessment-fields.tsx` | Form asesmen; filter kategori sesuai mode |
| `AssessmentTable` | halaman detail nilai | Daftar asesmen formatif/sumatif + aksi |
| `GradeGrid` | halaman asesmen | Grid input nilai per siswa |
| `GradeSummaryTable` | halaman detail nilai | Rekap formatif, sumatif, absensi, nilai akhir |
| `GradingSchemeTable` | halaman skema | Bobot per mapel + modal konfigurasi |
| `AssessmentCategoryTable` | halaman kategori | Master kategori asesmen |

Presentational component tidak boleh melakukan query DB. Data fetching ada di Server Component/data access.

---

## 6. State dan Feedback

### Empty states
- Guru tanpa jadwal: “Belum ada jadwal hari ini. Selamat beristirahat.”
- Kalender tanpa jadwal pada filter: “Belum ada jadwal pada filter ini.”
- Hari tanpa jam: “Belum ada jam untuk hari <nama>” + CTA **Gunakan Contoh Jam** / **Salin dari Hari Lain**.
- Kurikulum kosong: “Belum ada mapel untuk kelas ini” + CTA **Tambah Mapel**.
- Draft generator kosong: “Tidak ada blok pada draft” + ajakan buat pratinjau ulang.
- Kalender akademik kosong: “Belum ada event kalender” + CTA **Tambah Event**.
- Jurnal kosong: “Belum ada jurnal. Isi jurnal pertamamu.”
- Master kosong: “Belum ada data. Tambah data pertama.”
- Filter tidak menghasilkan data: “Tidak ada data pada filter ini.” + tombol Reset.

### Loading
- Tombol submit memakai spinner inline dan disabled selama pending.
- Aksi logout dan simpan konfigurasi memakai `SubmitButton` agar menampilkan spinner.
- Tombol filter/navigasi `method="get"` memakai `NavigationSubmitButton` agar menampilkan spinner hingga halaman baru dimuat.
- Tabel/list memakai `loading.tsx` atau skeleton sederhana.
- Aksi promosi menampilkan “Memproses N siswa…”.

### Error dan sukses
- Validasi form: pesan inline di bawah field, `aria-describedby`.
- Error transaksi dan konflik: toast global merah; detail teknis tidak ditampilkan.
- Sukses simpan/hapus/aktivasi: toast global hijau, termasuk dari redirect Server Action.
- Toast selalu tampil di pojok kanan atas (desktop, di bawah header) dan tetap di atas modal popup.
- Konflik jurnal ganda: arahkan ke jurnal yang sudah ada.
- Akses ditolak: halaman 403 sederhana / redirect ke dashboard.

### Konfirmasi
- Hapus/nonaktifkan data: modal konfirmasi dengan nama entitas.
- Aksi lain yang berisiko (aktivasi tahun/semester, buat contoh jam, simpan jurnal dengan siswa tidak hadir, cancel batch): modal konfirmasi.
- Commit promosi: tampilkan ringkasan + checkbox "Saya sudah memeriksa".

---

## 7. Aksesibilitas

- Kontras teks ≥ AA.
- Semua input punya `<label>` eksplisit; placeholder bukan pengganti label.
- Fokus ring jelas (`focus-visible:ring-2`).
- Form jurnal dan promosi dapat diselesaikan dengan keyboard.
- Status memakai ikon + teks.
- `role="status"`/`aria-live="polite"` untuk pesan sukses/error.
- Target tap ≥ 44×44 px.
- Tabel memiliki `<caption>` atau heading yang jelas.

---

## 8. Responsive Strategy

| Breakpoint | Fokus |
|---|---|
| `< 640px` | Form jurnal, dashboard guru, absensi satu kolom, kalender tab hari |
| `640–1024px` | Monitoring, tabel ringkas, wizard, kurikulum, kalender tab hari dengan tab lebih lega |
| `> 1024px` | Sidebar tetap, tabel lebar, master data, kalender semua hari sebagai baris |

Prinsip: fitur guru sempurna di mobile; fitur admin dioptimalkan untuk desktop tetapi tetap dapat dipakai di tablet. Kalender tidak boleh memaksa scroll horizontal pada mobile: gunakan tab hari; grid jam per hari boleh digeser horizontal.

---

## 9. Microcopy

- Label tombol berupa kata kerja: `Simpan`, `Isi Jurnal`, `Commit Promosi`.
- Sukses: “Jurnal tersimpan. Terima kasih.”
- Error: “Gagal menyimpan. Periksa koneksi lalu coba lagi.”
- Konflik: “Jurnal untuk pertemuan ini sudah ada. Kamu bisa mengeditnya.”
- Tanggal lokal: “Senin, 26 Okt 2026”, bukan ISO.
- Hindari jargon teknis pada UI guru.

---

## 10. Warna Status

| Status | Warna | Ikon |
|---|---|---|
| Hadir | success | `Check` |
| Sakit | warning | `Thermometer` |
| Izin | info | `FileText` |
| Alpa | danger | `XCircle` |
| Dispensasi | neutral | `BadgeCheck` |
| Belum diisi | danger-soft | `CircleAlert` |
| Sudah diisi | success-soft | `CircleCheck` |
| Istirahat | warning-soft | `Coffee` |
| Sholat / ibadah | info-soft | `Moon` |
| Draft generator | warning | `Clock` |
| Diterapkan | success | `CheckCircle2` |
| Dibatalkan | neutral | `XCircle` |
| Hari libur | info-soft | `CalendarOff` |

---

## 11. Definition of Done UI

- [x] Alur guru isi jurnal selesai dalam ≤ 3 tap setelah dashboard.
- [x] Form jurnal tanpa scroll horizontal di 360 px.
- [x] State loading, empty, error, success tersedia.
- [x] Aksi berisiko memiliki konfirmasi.
- [x] Form menggunakan label eksplisit dan dapat dioperasikan keyboard.
- [x] Status memakai warna + teks + ikon.
- [x] Jadwal mengajar tampil sebagai kalender baris per hari dan tetap nyaman di 360 px (tab hari).
- [x] Istirahat dan waktu sholat terlihat tanpa dihitung sebagai jam mengajar.
- [x] Hari aktif dan susunan jam per hari dapat diatur Admin/Waka dan divalidasi terhadap overlap.
- [x] Kurikulum kelas menampilkan JP mapel + pembagian guru dengan status cocok/tidak.
- [x] Kurikulum kelas dapat diimpor massal dari template Excel per tahun ajaran.
- [x] Draft generator memiliki pratinjau, daftar slot gagal, serta aksi commit/cancel dengan konfirmasi.
- [x] Tanggal libur menampilkan banner dan menonaktifkan daftar “belum diisi” pada monitoring.

