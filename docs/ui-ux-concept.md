# UI/UX Concept — SiJAR

| Field | Value |
|---|---|
| Design system | Tailwind CSS 4 + komponen lokal bergaya shadcn/ui; layout admin terinspirasi TailAdmin; acuan redesain `docs/panduan_redesain_ui_ux_sijar.md` |
| Icons / Font | `lucide-react`; **Plus Jakarta Sans** (body) + Geist Mono (kode/NISN) |
| Baseline | Mobile-first untuk guru; desktop-first untuk Admin/Waka; dual-experience role-adaptive |
| Bahasa | Indonesia formal tetapi hangat; hindari jargon teknis pada UI guru |

## 1. Prinsip Desain

1. Satu layar, satu tugas (form jurnal + absensi selesai tanpa pindah route).
2. Hadir adalah default; guru hanya menandai pengecualian.
3. Status terbaca tanpa membaca: warna + ikon + teks.
4. Aksi berisiko butuh pratinjau/konfirmasi (promosi, hapus master, hapus jadwal).
5. Aksesibel sejak awal: kontras AA, label eksplisit, fokus terlihat, target tap ≥44 px.
6. Feedback segera: loading, sukses, error di setiap aksi.
7. Mobile dulu untuk guru; form jurnal nyaman di 360 px.

## 1.1 Brand Identity

- Nama: **SiJAR — Sistem Informasi Akademik Sekolah**.
- Logo: monogram **S** putih menyatu dengan buku terbuka di atas tile indigo bergradien (`#6366F1` → `#4F46E5` → `#3730A3`); mark putih.
- Varian aset di `public/brand/`: app icon, mark transparan, mark mono, lockup horizontal. Implementasi `LogoMark`/`Logo` di `components/domain/logo.tsx`; dipakai sidebar (`app-shell`) & login. Jangan ganti dengan ikon Lucide.
- Favicon/PWA: `app/icon.svg`, `app/favicon.ico`, `app/apple-icon.png`, `public/icons/` (192, 512, maskable 512), `app/manifest.ts`. PNG/ICO adalah turunan SVG; regenerasi di luar build (mis. `sharp`) tanpa dependency runtime.
- Ukuran minimum 24 px digital / 12 mm cetak; clear space ≥25% tinggi mark; latar terang/gelap pakai app icon penuh, varian mono untuk satu warna/watermark.
- Jangan: meregangkan, memutar, mengganti warna mark, atau menambah bayangan.

## 2. Design Token

### Warna

| Token | Nilai | Pemakaian |
|---|---|---|
| `primary` / `primary-hover` | `#4F46E5` / `#4338CA` | Aksi utama, nav aktif / hover |
| `primary-soft` | `#EEF2FF` | Background nav aktif |
| `success` / `success-soft` | `#16A34A` / `#DCFCE7` | Hadir / sudah diisi |
| `warning` / `warning-soft` | `#D97706` / `#FEF3C7` | Izin / belum diisi |
| `danger` / `danger-soft` | `#DC2626` / `#FEE2E2` | Alpa, hapus permanen, error |
| `info` / `info-soft` | `#0284C7` / `#E0F2FE` | Sakit |
| `violet` | `#7C3AED` / `#F5F3FF` | Dispensasi |
| `neutral-*` | Tailwind slate | Background, border, teks, badge Nonaktif |
| `surface` / `canvas` | `#FFFFFF` / `#F8FAFC` | Kartu / background halaman (`bg-slate-50`) |

- Warna semantik status global (lihat §10) dipakai konsisten di jurnal, absensi, rekap, export preview, jadwal, dan penilaian; badge memakai border + latar lembut (`Badge` variants `success/warning/danger/info/neutral/primary/violet/blue/purple/pending/done/holiday`).
- Mode asesmen: `FORMATIF` aksen `blue-600` (`bg-blue-50 text-blue-700`), `SUMATIF` aksen `purple-600` (`bg-purple-50 text-purple-700`).
- Slot `BREAK`/`PRAYER` di kalender memakai gaya tipis `bg-slate-100/80 text-slate-500 border-dashed border-slate-300`.

### Tipografi & spacing

- Font utama: **Plus Jakarta Sans** via `next/font/google` (`--font-jakarta-sans`), fallback system UI; monospace Geist Mono untuk NISN/kode.
- **Wajib `tabular-nums`** pada kolom jam, nomor JP, NISN, angka persentase, nilai siswa, input numerik, badge angka, dan nilai `StatCard`.
- `text-xs` 12px metadata/badge; `text-sm` 14px tabel/helper; `text-base` 16px body/input mobile; `text-lg` 18px judul kartu; `text-xl` 20px section header; `text-2xl` 24px page title.
- Tabel data desktop: `text-sm`, cell padding `py-2 px-3` (`TableHead` `py-2.5 px-3`).
- Kontrol interaktif mobile: tinggi minimal `h-11` (44 px), input `text-base` (16 px, cegah auto-zoom iOS) lalu `sm:text-sm`.
- Spacing kelipatan 4: 4, 8, 12, 16, 24, 32, 48.
- Radius: `sm 6px`, `md 8px`, `lg 8px` tombol/input, `2xl 16px` kartu, `full` pill. Shadow kartu `0 1px 3px rgba(16,24,40,.05)`.
- Container konten maks 1600 px; padding halaman 12 px mobile / 16 px tablet / 24 px desktop.

## 3. Information Architecture & Navigasi

```text
/login
/dashboard                     ← isi sesuai role (guru: jadwal hari ini; waka/admin: coverage + ringkasan)
Guru:   /dashboard, /jadwal, /jurnal, /jurnal/isi/[scheduleId]?date=YYYY-MM-DD, /jurnal/[id],
        /nilai, /nilai/[classId]/[subjectId]?semesterId=..., /nilai/asesmen/[assessmentId], /rekap/absensi
Admin:  /admin/{tahun-ajaran,jurusan,kelas,mapel,guru,siswa,enrollment}, /jadwal, /jadwal/jam,
        /jadwal/generate, /kurikulum, /kalender-akademik, /jurnal, /nilai, /nilai/skema, /nilai/kategori,
        /nilai/rekap, /rekap/absensi, /guru-mapel, /promosi, /audit, /akun/password
Waka:   /dashboard, /jadwal, /jadwal/jam, /jadwal/generate, /kurikulum, /kalender-akademik, /guru-mapel,
        /jurnal, /nilai, /nilai/skema, /nilai/kategori, /nilai/rekap, /rekap/absensi, /promosi (pratinjau), /audit (read-only)
```

- **Role-adaptive (`AppShell`):**
  - **Mobile/tablet `< lg` (semua role):** **bottom navigation bar** sticky dengan 4 tab pintasan utama (`Hari Ini`/`Dashboard` sesuai role, `Jadwal`, `Jurnal`, `Nilai`) + tab ke-5 **`Menu`** yang membuka **drawer full-menu**. Isi drawer identik dengan menu desktop sesuai role/permission (termasuk Rekap Absensi untuk guru; Operasional/Akademik/Penilaian/Master & Sistem untuk Admin/Waka) sehingga tidak ada menu desktop yang hilang di mobile. Drawer mendukung `Esc`, tutup via backdrop/tombol, dan memuat Ubah Password + Keluar.
  - **Desktop `>= lg`:**
    - **GURU murni** (semua role `GURU`): sidebar ramping `w-60` berisi 5 menu guru (`Hari Ini`, `Jadwal`, `Jurnal`, `Nilai`, `Rekap Absensi`). Ganti password/logout ada di menu avatar pojok kanan atas.
    - **WAKA_KURIKULUM / ADMIN / multi-role:** sidebar collapsible (`w-60`, diringkas `w-20`) dengan heading section kecil (`text-xs font-semibold uppercase tracking-wider text-slate-400`): **Operasional** (Dashboard, Monitoring Jurnal, Rekap Absensi), **Akademik** (Kalender Akademik, Susunan Jam, Kurikulum, Jadwal & Editor, Generate Jadwal), **Penilaian** (Kategori Nilai, Skema Nilai, Daftar & Finalisasi Nilai), **Master & Sistem** (Tahun Ajaran, Jurusan, Kelas, Mapel, Guru, Siswa, Enrollment, Mapping Guru–Mapel, Naik Kelas, Audit Log).
  - Multi-role (Waka + Guru) tetap memakai sidebar lengkap; `/dashboard` dipisah dua zona vertikal: **Zona 1 Jadwal Mengajar Saya Hari Ini** di atas, **Zona 2 Monitoring Coverage Sekolah** di bawah.
- Top bar 72 px: judul halaman + popover bantuan + user menu; sengaja tanpa pencarian global, pengalih tema, notifikasi.
- Grup navigasi dapat dilipat; item nav difilter role/permission; item aktif latar indigo lembut + ikon/teks indigo.
- Tiap item menu punya tooltip `title`; ikon bantuan (?) di top bar membuka popover **Cara kerja halaman ini** per halaman.
- User menu memuat tautan **Ubah Password** ke `/akun/password`.
- Tabel route + hak akses kanonik: `docs/architecture.md`.

## 4. Alur & Perilaku UI

### 4.1 Dashboard Guru & Kalender Jadwal

- Header menampilkan tanggal hari ini format Indonesia (zona `Asia/Jakarta`); jika `affects_journal=true`, banner hari libur tampil tenang.
- Kartu jadwal hari ini (kartu vertikal mudah diketuk): kiri rentang jam aktual (`07:00–08:30`, `tabular-nums`) + `JP 1–2`; tengah nama mapel (bold) + kelas + ruang; kanan/bawah badge status (`Belum diisi` amber / `Sudah diisi` emerald) + tombol `Isi Jurnal` (primary) atau `Lihat / Edit` (sekunder). Kosong: “Belum ada jadwal hari ini. Selamat beristirahat.”
- Monitoring Waka/Admin: 4 KPI card (*Total Slot*, *Sudah Diisi*, *Belum Diisi*, *Coverage %*); hari libur menampilkan coverage `N/A` dan menyembunyikan daftar belum diisi. Daftar slot belum diisi punya filter cepat Kelas/Mapel/Guru (client) + tombol **Tandai Libur** (modal konfirmasi berisi jumlah jurnal existing).
- Kalender guru `/jadwal`: satu baris per hari aktif; tiap hari memakai susunan jam/istirahat/sholat sendiri; chip istirahat/sholat di header baris; blok memuat mapel, kelas (guru) atau mapel/kelas/guru (Waka/Admin), rentang jam, ruang; warna blok beda per mapel, teks tetap utama. Desktop/tablet ≥1024 px semua hari sebagai baris; mobile <1024 px tab hari dapat digeser (`Sen · Sel · ...` + jumlah jadwal), baris dapat digeser horizontal. Hari tanpa jam menampilkan pesan + tautan atur jam. Admin/Waka memilih **Kalender untuk** (default kelas pertama).

### 4.2 Form Jurnal + Absensi

- **Header ringkas sticky** di mobile: mapel · kelas, tanggal lokal, rentang jam JP (tidak perlu diedit ulang) + tautan kembali ke dashboard.
- Field Materi `*` dan Aktivitas `*` berupa textarea ringkas; Catatan opsional berada di accordion **“Tambah catatan opsional”** agar form tetap pendek.
- **Absensi exception-based:** default semua siswa `HADIR`; tidak ada dropdown penuh per baris. Tiap siswa memakai **segmented pill** `H` | `S` | `I` | `A` | `D` (target sentuh 44 px, warna semantik) + kotak **pencarian nama/NISN** cepat. Baris tidak hadir tetap punya aksen kiri lembut dan catatan opsional per siswa. Ringkasan jumlah ketidakhadiran dihitung live di client.
- **Sticky bottom action bar** (mobile) menampilkan ringkasan live (mis. `32 H • 1 S • 1 A`) + tombol submit full-width **Simpan Jurnal & Absensi** dengan state pending. Di desktop bar tetap menempel di bagian bawah form.
- Submit mengirim semua status; server hanya menyimpan yang tidak hadir. Jika jurnal sudah ada → mode edit terisi. Konfirmasi ringan sebelum simpan jika ada siswa tidak hadir; server tetap validasi.
- Detail jurnal: header mapel/kelas/tanggal/jam/guru; blok materi/aktivitas/catatan; statistik hadir/sakit/izin/alpa/dispensasi; tabel siswa + status; tombol Edit (owner/Admin).

### 4.3 Monitoring Waka/Admin & Rekap Absensi

- Monitoring `/jurnal`: stat total slot, sudah diisi, belum diisi, coverage % + progress bar; daftar “Belum diisi” (guru — mapel · kelas (jam)); filter kelas/mapel/guru; pilih tanggal; data per tanggal & semester terpilih; bisa buka detail jurnal terisi.
- Tanggal libur (`affects_journal=true`): banner **“Hari libur: <nama>”**, coverage `N/A`, daftar “belum diisi” disembunyikan. Aksi cepat **Tandai Libur** menampilkan peringatan jumlah jurnal existing; jurnal tidak dihapus.
- Rekap `/rekap/absensi`: filter dari/sampai/kelas/mapel; ringkasan total ketidakhadiran; tabel siswa, NISN, kelas, sakit, izin, alpa, dispensasi, total; tombol **Export Excel** menghasilkan `.xlsx` sesuai filter dengan sheet Ringkasan, Rekap per Kelas, Rekap per Mapel, Rekap Kelas-Mapel, Detail Siswa (seluruh siswa aktif termasuk selalu hadir, persentase + risiko), Rekap Siswa-Mapel, Metodologi (definisi metrik, asumsi, keterbatasan). Guru dibatasi kelas/mapel diajar.

### 4.4 Editor Jadwal Interaktif, Kosongkan & Salin Jadwal

- `/jadwal` Admin/Waka: editor interaktif grid mingguan menjadi jalur edit utama; tabel **Daftar Jadwal** tetap di bawah sebagai daftar audit.
- Layout editor **split-pane desktop**: sidebar kiri daftar kelas (coverage %, slot kosong) atau guru (total JP, overload); area tengah grid mingguan interaktif dengan warna pastel tipis per mapel; inspector kanan **collapsible** dengan 2 tab:
  1. `Detail Blok`: form ubah JP/guru/mapel/kelas/ruang, pindah/tukar, pecah/gabung, hapus, atau tambah slot.
  2. `Perlu Perhatian`: daftar temuan analitik live (bentrok guru/kelas, slot kosong per kelas, guru overload, JP target vs aktual, ketidaksesuaian pola sesi Global/Override vs aktual, jadwal di luar kurikulum); klik temuan memfokuskan kelas/guru terkait di grid.
- Metrik live: JP terjadwal, kapasitas, coverage %, guru overload, jumlah temuan.
- Pindah: klik blok → Pindah → klik slot kosong (slot valid hijau, konflik ditolak dengan alasan); drag-drop desktop didukung. Tukar: blok A → Tukar → blok B durasi JP sama (durasi beda diarahkan ke Pindah/Ubah JP). Edit JP: mapel/guru/kelas/hari/jam mulai/durasi JP/ruang; blok bisa dipecah pada titik JP, digabung dengan blok bersebelahan mapel/guru/kelas sama, atau dihapus. Tambah: klik slot kosong membuka form di inspector dengan hari/jam/kelas terisi.
- Perubahan ditahan sebagai **staged changes**; **floating bottom action bar** hanya muncul saat ada perubahan belum disimpan, berisi jumlah perubahan + `Undo`, `Redo`, `Batal`, dan `Simpan Batch`. Simpan batch satu transaksi server + audit per jadwal; validasi ulang bentrok/hari aktif/jam/mapping. Peringatan sebelum meninggalkan halaman saat ada perubahan staged. Setelah commit draft generate → diarahkan `/jadwal?semesterId=...`.
- **Kosongkan Jadwal** di header `/jadwal` (muncul jika semester terpilih punya jadwal aktif): konfirmasi → soft delete semua jadwal aktif semester; ditolak seluruhnya jika ada jadwal ber-jurnal (pesan jumlahnya); audit `schedule.delete_all`.
- **Export Excel** jadwal pelajaran (Admin/Waka, `manage:jadwal`) menghasilkan `.xlsx` matriks per kelas dengan kolom `CEK GURU` penanda `DUPLIKAT`.
- **Salin Jadwal** di header `/jadwal`: modal pilih semester sumber lebih awal (default terdekat); checkbox **Salin jadwal mengajar** default aktif; **Salin susunan jam pelajaran** aktif hanya jika semester tujuan belum punya jam (jika sudah ada, nonaktif); kelas dipetakan via kenaikan tingkat/aturan promosi; pesan modal mengingatkan jalankan promosi lebih dulu; hasil via toast (jam/jadwal disalin, dilewati + alasan: kelas tanpa padanan, bentrok, jam tidak tersedia, guru-mapel belum dipetakan); tidak menghapus data tujuan.

### 4.5 Hari Aktif & Susunan Jam (`/jadwal/jam`)

- Pilih semester; panel **Hari Aktif** checkbox Senin–Minggu; tab hari untuk hari aktif.
- Jika semester belum punya jam: header **Salin Jam dari Semester Lain** (sumber semester lebih awal yang punya jam; menyalin seluruh `time_slots`).
- CRUD `LESSON`/`BREAK`/`PRAYER` per hari: nama, jenis, nomor jam pelajaran (wajib `LESSON`), jam mulai, jam selesai.
- Hari aktif tanpa jam: **Gunakan Contoh Jam** dan **Salin dari Hari Lain**.
- Validasi overlap per hari; nomor jam unik per hari per semester; hari berjadwal tidak dapat dinonaktifkan.

### 4.6 Kurikulum Kelas (`/kurikulum`)

- Filter tahun ajaran & kelas; kartu ringkasan total JP kelas, kapasitas minggu, sisa kapasitas.
- Tabel mapel: nama, JP/minggu, daftar guru + JP + sumber pola sesi (override manual / opsi global / fleksibel), status cocok/tidak.
- Kartu **Pola Sesi Global** (`#pola-sesi`): dikelompokkan per JP guru (mis. 6 JP → `3+3`, `4+2`, `2+2+2` sesuai prioritas kiri); modal tambah/ubah mengisi JP sekali + textarea banyak pola satu per baris (urutan baris = `sort_order`); modal ubah mengganti seluruh opsi JP atomik; hapus menghapus semua opsi JP; total tiap pola = JP guru; JP tanpa pola → fallback fleksibel.
- Modal **Tambah Mapel** massal: cari + centang banyak mapel, atur JP per baris (isian cepat untuk semua terpilih), simpan; mapel sudah ada dilewati otomatis; pola sesi diatur setelahnya.
- Modal **Ubah JP & Guru**: input JP mapel; tiap guru input JP/minggu + input sesi opsional (mis. `4,2`) untuk override; total JP guru = JP mapel dan total override = JP guru, sehingga JP bisa diturunkan jika pembagian guru disesuaikan dalam satu simpan; sesi kosong ikut pola global; tanpa pola global → fleksibel; jika belum ada guru terpetakan, JP mapel boleh diubah tanpa pembagian guru.
- Modal **Import Excel**: unggah template `.xlsx` kolom Kelas, Kode Mapel, Nama Mapel, JP per Minggu untuk semua kelas tahun ajaran terpilih + tautan unduh template; baris kelas+mapel sama dijumlahkan; mapel baru tidak dibuat; import dibatalkan seluruhnya bila ada baris invalid; pembagian sesi diatur setelah import.
- Aksi **Hapus** menghapus mapel dari kelas + pembagian gurunya. Peringatan jika total JP kelas ≠ kapasitas semester.

### 4.7 Generate Jadwal (`/jadwal/generate`)

- Pilih semester; kartu readiness: hari aktif & JP per hari (dari `/jadwal/jam`), kapasitas, jumlah mapel/pembagian guru, lalu **Checklist Readiness** vertikal dengan ikon tegas (`✓` hijau, `!` kuning warning, `✕` merah error). Setiap baris temuan/error punya tautan deep-link ke halaman perbaikan (`/kurikulum`, `/kurikulum#pola-sesi`, atau `/jadwal/jam`); jika ada error, alert error terakhir + tombol **Buat Pratinjau** disabled.
- Tabel **Total JP Kelas vs Kapasitas /jadwal/jam**: JP terbagi, kapasitas, status **Penuh / Kurang X JP / Kelebihan X JP**. Kapasitas 0 → error + tautan **Atur / salin jam pelajaran** ke `/jadwal/jam`; JP kelas kurang → error + tautan **Atur JP di Kurikulum Kelas** ke `/kurikulum`; generate ditolak sampai JP = kapasitas.
- Form opsi: batas JP berurutan (default 2, fallback guru tanpa pola), jumlah percobaan heuristik (default 24), batas waktu CP-SAT (default 20 detik, hanya saat fallback).
- **Buat Pratinjau** nonaktif selama readiness error. Jika heuristik + CP-SAT tidak dapat mengisi semua slot: generate ditolak, tidak simpan draft, tampilkan status solver (`INFEASIBLE`/`UNKNOWN`/`ERROR`) + alasan; `INFEASIBLE` sesi strict → hasil diagnosa relaksasi. Error terakhir disimpan per semester dan tampil sebagai alert **Error terakhir generate** (pesan, waktu, user, opsi) sampai generate berikutnya berhasil.
- Pratinjau: statistik, status solver (`HEURISTIC`/`OPTIMAL`/`FEASIBLE`), **Analitik Pola Sesi Terpilih** (metrik ringkas assignment/total JP/total pertemuan/rata-rata JP per sesi/sumber Global-Override, distribusi pola, ringkasan per kelas, detail per kelas berisi mapel, guru, JP, pola, jumlah sesi, sumber), kartu blok per kelas lalu per hari (semua kelas terbuka); tiap hari `X/Y JP`; draft lama belum penuh menampilkan daftar **Jam kosong**.
- Pratinjau draft menampilkan **alert bar** di atas konten: *“Mode Pratinjau (DRAFT) — Jadwal aktif belum berubah.”* beserta tombol **Commit ke Jadwal Aktif** dan **Batalkan Draft**; commit hanya untuk draft coverage penuh (draft kosong: tombol commit nonaktif + pesan), batalkan selalu ada. Riwayat run per semester + tautan lihat; run `DRAFT`/`CANCELLED` bisa dihapus, `COMMITTED` tanpa aksi hapus.

### 4.8 Kalender Akademik (`/kalender-akademik`)

- Filter semester & bulan; tabel event: nama, jenis, rentang tanggal, pengaruh monitoring, catatan.
- Modal tambah/ubah: nama, jenis (`HOLIDAY`/`EXAM`/`EVENT`/`OTHER`), tanggal mulai/selesai (default `end = start`), checkbox mengecualikan jurnal, catatan; validasi rentang di dalam semester & tidak overlap.
- Dashboard/monitoring menampilkan banner hari libur; aksi cepat Tandai Libur dengan peringatan jurnal existing.

### 4.9 Promosi (`/promosi`)

- Step 1 pilih tahun asal & tujuan → **Tampilkan Pratinjau**. Step 2 tabel Kelas Asal, Aksi, Kelas Tujuan, Siswa + ringkasan (promote · graduate · konflik) + tombol Commit Promosi. Mapping otomatis dari aturan atau grade+1/section sama.
- Commit hanya Admin; Waka pratinjau. Setelah commit: halaman hasil + **Batalkan Batch** jika tahun tujuan belum aktif.
- Commit dibuka lewat **Confirmation Modal** yang merangkum dampak angka (total siswa aktif, naik kelas, lulus, tinggal) + checkbox “Saya sudah memeriksa”; tombol konfirmasi nonaktif sebelum checkbox dicentang. Override per siswa P1 (saat ini per kelas).

### 4.10 Master Data, Enrollment, Import Siswa, Mapping

- Pola halaman master: judul + deskripsi + **Tambah**; bar filter (pencarian teks server-side, filter kontekstual tahun ajaran/jurusan/kelas/mapel/status Aktif/Nonaktif/Semua, **Terapkan**, **Reset**); ringkasan jumlah, sorting kolom, grouping bila relevan, pagination server-side default 20 + pilihan 10/20/50/100 baris; tabel dengan menu aksi (**Ubah**, **Reset Password** khusus guru, **Nonaktifkan/Aktifkan**, **Hapus**); badge `Nonaktif` abu-abu (`bg-slate-100 text-slate-600`); **empty state** ramah saat hasil filter kosong lengkap dengan tombol **Reset Filter**; form tambah/edit dalam modal popup (tutup otomatis setelah sukses); konfirmasi Nonaktifkan/Hapus memakai modal dengan nama entitas, Hapus permanen teks peringatan lebih tegas.
- Reset Password guru: konfirmasi → reset ke `test1234`, audit. Filter/sorting/pagination di query string (bookmarkable); pencarian/filter server-side.
- Tabel non-paginated panjang (daftar kehadiran jurnal, rekap nilai, input nilai asesmen, daftar kelas-mapel, kurikulum, kalender, pratinjau promosi, rekap per kelas) memakai max-height `65vh` + scroll internal + sticky header; tabel master terpaginasi tanpa max-height.
- Nonaktifkan hanya ubah `is_active`; baris tetap muncul di filter status dengan aksi **Aktifkan**. Hapus hanya berhasil tanpa relasi; jika dipakai tampil pesan menyarankan Nonaktifkan. Jurnal/absensi/nilai final tanpa aksi Hapus.
- Master siswa: seleksi massal baris halaman aktif → pilih **Aktif**/**Nonaktif** → konfirmasi; status akun & status enrollment di kolom terpisah.
- Enrollment massal: modal besar, pilih kelas + status, cari siswa, paginasi 50 baris, dapat digulir; siswa sudah terdaftar ditandai & tidak bisa dipilih; **Pilih semua hasil**/**Bersihkan**; toast hasil (dibuat, diaktifkan kembali, dilewati). Daftar enrollment: filter tahun ajaran, cari nama/NISN, filter kelas/status, sorting, pagination, per-page. Aksi **Ubah** per baris (kelas+status); **pindah kelas massal** (tahun ajaran sama, update enrollment bukan enrollment baru) dan **ubah status massal**; kenaikan tahun ajaran lewat `/promosi`.
- Import Siswa: tombol **Import Excel** di `/admin/siswa` → modal ringkasan + **Unduh Template Excel** + input file; link unduh `?year=<id>`; sheet **Siswa**, **Kelas**, **Petunjuk**; validasi penuh, error menampilkan nomor baris + penyebab; sukses toast jumlah siswa baru/enrollment/NISN dilewati; kolom Kelas kosong → siswa tanpa enrollment; batas 5 MB / 5000 baris.
- Mapping guru–mapel: pencarian guru/mapel, filter guru/mapel, sorting, pagination; **Mapping Massal** satu guru + banyak mapel, mapping ada dilewati; tombol download Excel siswa & guru mengikuti filter aktif.

### 4.11 Ubah Password (`/akun/password`)

- Satu card **Keamanan Akun**: password saat ini, password baru, konfirmasi; tiap field punya tombol ikon mata tampil/sembunyi. Password baru min 8 karakter & beda dari saat ini. Sukses → toast; tidak memaksa logout. Password lama salah → error form tanpa detail hash.

### 4.12 Penilaian

- **`/nilai`**: filter semester; guru kelas-mapel jadwalnya, Admin/Waka semua; tabel kelas, mapel, guru, jumlah asesmen, jumlah siswa, status finalisasi, **Buka Nilai**; stat card jumlah kelas-mapel/asesmen/final; aksi cepat **Skema Nilai** & **Kategori** sesuai permission.
- **`/nilai/[classId]/[subjectId]`**: header mapel+kelas+semester/tahun; **banner status tegas** `DRAFT` (amber), `FINAL` (emerald), atau `LOCKED` (rose); stat siswa aktif/jumlah asesmen/nilai lengkap/status rapor; card skema (bobot, kebijakan absensi, pembulatan); tabel asesmen (mode `FORMATIF` biru / `SUMATIF` ungu, kategori+judul, tanggal, maks, bobot, progres `terisi/siswa`, status, aksi input/ubah/hapus); **form asesmen memakai 2 kartu radio besar** `FORMATIF`/`SUMATIF` sebelum dropdown kategori yang sudah terfilter otomatis; tabel rekap siswa dengan **sticky first column**, sorotan `bg-rose-50/60` untuk nilai di bawah KKTP, tombol **Filter siswa belum dinilai** saat finalisasi diblokir; card finalisasi (Finalisasi → Kunci → **Unlock** Admin lewat Confirmation Modal yang mewajibkan input **Alasan Unlock** minimal 5 karakter sebelum tombol konfirmasi aktif); tombol **Unduh Nilai Akhir** hanya saat `FINAL`/`LOCKED` (tidak muncul saat `DRAFT`).
- **Rekap nilai per kelas `/nilai/rekap`**: matriks baris siswa aktif × kolom mapel kurikulum kelas; filter semester & kelas; Admin/Waka semua kelas, wali kelas kelasnya, guru mapel tidak memakai halaman ini; snapshot `FINAL`/`LOCKED`; sel belum final kuning dihitung belum lengkap; **Unduh Excel** 3 sheet **Rekap Nilai**, **Status Finalisasi**, **Detail Komponen**; boleh export walau sebagian belum final + banner peringatan.
- **Grid nilai `/nilai/asesmen/[assessmentId]`**: satu baris per siswa; input nilai 0..max dengan `<input type="number" inputmode="decimal">` + catatan opsional (disembunyikan di mobile agar tetap satu kolom); kolom siswa **sticky** saat scroll horizontal; sorotan `bg-rose-50/60` bila nilai ternormalisasi di bawah KKTP; status terisi/kosong; form native + Server Action; mode baca jika final/terkunci atau tidak berhak.
- **Skema `/nilai/skema`**: filter semester; tabel mapel + bobot absensi/formatif/sumatif, kebijakan, status default/tersimpan; modal per mapel: tiga bobot total 100%, kebijakan absensi, pembulatan, KKTP; peringatan default hanya alpa mengurangi.
- **Kategori `/nilai/kategori`**: tabel nama, mode (Formatif/Sumatif), urutan, status; modal mode wajib; nama unik per mode (Praktik boleh di kedua mode); nonaktifkan tanpa hapus asesmen lama, dapat diaktifkan kembali; hapus permanen hanya kategori belum dipakai asesmen.

### 4.13 Audit Log

- Tabel waktu, aktor, action, entity, payload ringkas + filter aksi/entitas/tanggal/cari/sorting/pagination. Waka read-only. Admin melihat aksi hapus per baris, hapus hasil filter (wajib filter), dan **Bersihkan lebih dari** 3/6/12/24 bulan; semuanya lewat modal konfirmasi.

## 5. Komponen Inventory

| Komponen | Lokasi | Fungsi |
|---|---|---|
| `AppShell` | `components/domain/app-shell.tsx` | Navigasi role-adaptive: bottom nav 4 tab + `Menu` (drawer full-menu identik desktop) untuk semua role di `< lg`; sidebar ramping guru / collapsible ber-section Admin/Waka di `>= lg`; top bar, user menu |
| `MonitoringUnfilledList` | `components/domain/monitoring-unfilled-list.tsx` | Daftar slot belum diisi dashboard dengan filter cepat kelas/mapel/guru |
| `PageHeader` | `components/ui/page-header.tsx` | Judul, deskripsi, aksi kanan |
| `Card`, `Button`, `Badge`/`StatusPill` | `components/ui/{card,button,badge}.tsx` | Container, varian primary/secondary/ghost/danger, status berwarna + teks |
| `Input`, `Textarea`, `Select`, `PasswordInput` | `components/ui/form.tsx` | Form primitives label/error/aria-describedby + toggle password |
| `Table` | `components/ui/table.tsx` | Tabel responsive `text-sm` sel `py-2 px-3` + `tabular-nums`; `TableGroupRow`; `containerClassName`/`TABLE_SCROLL_CLASS` max-height; `TableHeader sticky` |
| `TableEmptyRow` | `components/ui/table-empty-row.tsx` | Empty state di dalam tabel dengan tombol Reset Filter |
| `FilterBar`, `SearchField`, `SortableHead`, `SortLinks`, `Pagination` | `components/ui/*` | Filter GET Terapkan/Reset, pencarian, sorting, pagination |
| `EmptyState`, `Alert` | `components/ui/*` | Data kosong + CTA; info/warning/error |
| `SubmitButton`, `NavigationSubmitButton` | `components/ui/*` | Pending state `useFormStatus` untuk form action / form navigasi GET |
| `ToastProvider`/`FlashToast` | `components/ui/{toast,flash-toast}.tsx` | Toast global pojok kanan atas (di bawah header) dari flash URL |
| `Modal`, `ModalForm` | `components/ui/{modal,modal-form}.tsx` | Overlay portal `z-50`, backdrop, Escape, focus trap, restore focus; selalu di bawah toast; bungkus `ActionForm` |
| `HelpPopover` | `components/ui/help-popover.tsx` | Popover “Cara kerja halaman ini” di top bar |
| `ConfirmSubmit` | `components/ui/confirm-submit.tsx` | Tombol aksi berisiko + modal konfirmasi |
| `ScheduleCard`, `TeachingCalendar` | `components/domain/*` | Kartu jadwal guru; kalender baris per hari dengan jam sendiri |
| `AttendanceForm` | `components/domain/attendance-form.tsx` | Form jurnal + absensi client-side |
| `ScheduleEditorWorkspace` | `components/domain/schedule-editor-workspace.tsx` | Editor jadwal split-pane: grid pastel, inspector collapsible 2 tab (Detail Blok / Perlu Perhatian), floating staged action bar |
| `BulkEnrollmentForm`, `EnrollmentTable`, `StudentTable` | `components/domain/*` | Enrollment massal, tabel enrollment (ubah/pindah/status massal), tabel siswa (seleksi status) |
| `AssessmentFields` | `components/domain/assessment-fields.tsx` | Form asesmen: radio cards Formatif/Sumatif; filter kategori sesuai mode |
| `GradeRecapTable`, `UnlockGradesForm`, `CommitPromotionForm` | `components/domain/*` | Rekap siswa sticky + filter belum dinilai/highlight KKTP; modal unlock beralasan; modal commit promosi dry-run |
| `AssessmentTable`, `GradeGrid`, `GradeSummaryTable`, `GradingSchemeTable`, `AssessmentCategoryTable`, `GradingScopeTable` | halaman `/nilai` | Asesmen, grid input, rekap komponen, skema, kategori, daftar kelas-mapel |
| `CurriculumTable`, `GeneratePreview`, `AcademicCalendarTable`, `JournalTable`, `PromotionPreview` | halaman terkait | Kurikulum, pratinjau generator, kalender akademik, jurnal, promosi |

Presentational component tidak boleh query DB; data fetching di Server Component/data-access.

## 6. State & Feedback

### Empty states
- Guru tanpa jadwal: “Belum ada jadwal hari ini. Selamat beristirahat.”
- Kalender tanpa jadwal pada filter: “Belum ada jadwal pada filter ini.”
- Hari tanpa jam: “Belum ada jam untuk hari <nama>” + CTA **Gunakan Contoh Jam** / **Salin dari Hari Lain**.
- Kurikulum kosong: “Belum ada mapel untuk kelas ini” + CTA **Tambah Mapel**.
- Draft generator kosong: “Tidak ada blok pada draft” + ajakan buat pratinjau ulang.
- Kalender akademik kosong: “Belum ada event kalender” + CTA **Tambah Event**.
- Jurnal kosong: “Belum ada jurnal. Isi jurnal pertamamu.”
- Master kosong: “Belum ada data. Tambah data pertama.”
- Filter tanpa hasil: “Tidak ada data pada filter ini.” + tombol Reset.

### Loading, error, sukses
- Submit button: spinner inline + disabled saat pending; logout/simpan konfigurasi memakai `SubmitButton`; filter/navigasi GET memakai `NavigationSubmitButton`; tabel/list memakai `loading.tsx`/skeleton sederhana; promosi menampilkan “Memproses N siswa…”.
- Validasi form: pesan inline di bawah field + `aria-describedby`; error transaksi/konflik: toast merah; sukses simpan/hapus/aktivasi: toast hijau (termasuk dari redirect Server Action). Detail teknis tidak ditampilkan.
- Konflik jurnal ganda: arahkan ke jurnal yang sudah ada. Akses ditolak: halaman 403 sederhana / redirect dashboard.

### Konfirmasi
- Hapus/nonaktifkan data: modal konfirmasi dengan nama entitas.
- Aksi berisiko lain (aktivasi tahun/semester, buat contoh jam, simpan jurnal dengan siswa tidak hadir, cancel batch, commit promosi): modal konfirmasi; commit promosi + checkbox “Saya sudah memeriksa”.

## 7. Aksesibilitas

- Kontras teks ≥ AA; semua input punya `<label>` eksplisit (placeholder bukan pengganti label); fokus ring jelas (`focus-visible:ring-2`).
- Form jurnal & promosi dapat diselesaikan dengan keyboard; status memakai ikon + teks.
- `role="status"`/`aria-live="polite"` untuk pesan sukses/error; target tap ≥44×44 px; tabel punya `<caption>` atau heading jelas.

## 8. Responsive Strategy

| Breakpoint | Fokus |
|---|---|
| `< 640px` | Form jurnal, dashboard guru, absensi satu kolom, kalender tab hari |
| `640–1024px` | Monitoring, tabel ringkas, wizard, kurikulum, kalender tab hari lebih lega |
| `> 1024px` | Sidebar tetap, tabel lebar, master data, kalender semua hari sebagai baris |

Fitur guru sempurna di mobile; fitur admin optimal di desktop tapi tetap dapat dipakai di tablet. Kalender tidak memaksa scroll horizontal di mobile (pakai tab hari; grid jam per hari boleh digeser horizontal).

## 9. Microcopy

- Label tombol kata kerja: `Simpan`, `Isi Jurnal`, `Commit Promosi`.
- Sukses: “Jurnal tersimpan. Terima kasih.” Error: “Gagal menyimpan. Periksa koneksi lalu coba lagi.” Konflik: “Jurnal untuk pertemuan ini sudah ada. Kamu bisa mengeditnya.”
- Tanggal lokal: “Senin, 26 Okt 2026”, bukan ISO.

## 10. Warna Status

| Status | Warna (kelas semantik) | Ikon |
|---|---|---|
| Hadir (`HADIR`) | emerald `bg-emerald-50 text-emerald-700 border-emerald-200` | `Check` |
| Sakit (`SAKIT`) | sky `bg-sky-50 text-sky-700 border-sky-200` | `Thermometer` |
| Izin (`IZIN`) | amber `bg-amber-50 text-amber-700 border-amber-200` | `FileText` |
| Alpa (`ALPA`) | rose `bg-rose-50 text-rose-700 border-rose-200` | `XCircle` |
| Dispensasi (`DISPENSASI`) | violet `bg-violet-50 text-violet-700 border-violet-200` | `BadgeCheck` |
| Belum diisi | amber `bg-amber-50 text-amber-800 border-amber-300` | `CircleAlert` |
| Sudah diisi | emerald `bg-emerald-50 text-emerald-800 border-emerald-300` | `CircleCheck` |
| Istirahat / Sholat | slate tipis `bg-slate-100/80 text-slate-500 border-dashed border-slate-300` | `Coffee` / `Moon` |
| Hari libur (`affects_journal`) | slate `bg-slate-100 text-slate-600 border-slate-300` | `CalendarOff` |
| Draft generator | amber | `Clock` |
| Diterapkan | emerald | `CheckCircle2` |
| Dibatalkan | neutral | `XCircle` |

## 11. Definition of Done UI

- [x] Alur guru isi jurnal ≤3 tap setelah dashboard; form jurnal tanpa scroll horizontal di 360 px.
- [x] State loading, empty, error, success tersedia; aksi berisiko punya konfirmasi; form label eksplisit + keyboard; status warna+teks+ikon.
- [x] Jadwal mengajar kalender baris per hari nyaman di 360 px (tab hari); istirahat/sholat terlihat tanpa dihitung jam mengajar.
- [x] Hari aktif & susunan jam per hari dapat diatur Admin/Waka + validasi overlap.
- [x] Kurikulum kelas menampilkan JP + pembagian guru dengan status cocok/tidak; dapat diimpor massal dari template Excel.
- [x] Draft generator punya pratinjau, daftar slot gagal, commit/cancel dengan konfirmasi.
- [x] Tanggal libur menampilkan banner dan menonaktifkan daftar “belum diisi” pada monitoring.
- [x] Redesain role-adaptive: bottom nav + drawer `Menu` untuk semua role di mobile/tablet (menu mobile identik desktop), sidebar ramping guru & sidebar collapsible ber-section Admin/Waka di desktop; dashboard multi-role dua zona; font Plus Jakarta Sans + `tabular-nums` + palet status semantik konsisten.
- [x] Form jurnal + absensi: header sticky, catatan accordion, segmented pill H/S/I/A/D, pencarian siswa, live summary + sticky bottom action bar dengan state pending.
- [x] Editor jadwal split-pane: grid pastel, inspector collapsible dengan tab Detail Blok / Perlu Perhatian, floating staged action bar (Undo/Redo/Batal/Simpan Batch).
- [x] Generate jadwal: checklist readiness ikon ✓/!/✕ dengan deep-link, alert error terakhir, disabled state, alert bar mode draft DRAFT + Commit/Batalkan Draft.
- [x] Penilaian: radio cards Formatif/Sumatif, banner status DRAFT/FINAL/LOCKED, filter siswa belum dinilai, sticky first column, highlight di bawah KKTP, `inputmode="decimal"`, modal unlock wajib alasan.
- [x] Master data: empty state dalam tabel + Reset Filter, badge Nonaktif netral; konfirmasi promosi merangkum dampak angka.
