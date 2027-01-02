# UI/UX Redesign Specification — SiJAR (Sistem Informasi Akademik Sekolah)

Dokumen ini adalah acuan implementasi redesain UI/UX untuk proyek **SiJAR**.
Gunakan spesifikasi ini sebagai *source of truth* saat melakukan refactor atau pembuatan komponen di **Next.js 16 (App Router) + React 19 + Tailwind CSS 4**.

---

## 1. Tujuan & Prinsip Desain Utama

1. **Dual-Experience (Role-Adaptive):**
   - **Guru (Mobile-First & Cepat):** Fokus pada alur *single input* jurnal + absensi di bawah 2 menit. Prioritaskan *touch target* minimal `44px` (`h-11`), minimalkan scroll, dan sembunyikan kompleksitas administratif.
   - **Waka Kurikulum & Admin (Desktop-First & Padat Data):** Fokus pada efisiensi ruang layar, tabel kompak, *split-pane workspace* untuk editor jadwal, serta kejelasan status validasi (*readiness* & analitik).
2. **Progressive Disclosure:** Jangan menampilkan semua aksi sekaligus di satu layar. Tampilkan informasi kontekstual terlebih dahulu; detail lanjutan ditaruh di panel inspektor, drawer, atau tab sekunder.
3. **Zero Ambiguity:** Gunakan warna semantik yang konsisten di seluruh modul (jurnal, rekap absensi, jadwal, penilaian).
4. **Batasan Teknis Wajib:**
   - Gunakan komponen lokal di `components/ui` (gaya shadcn/ui) **tanpa menambahkan Radix UI**.
   - Form tetap menggunakan native `<form>` + Server Actions + `useActionState`.
   - Wajib memiliki indikator `pending/loading` yang jelas pada tombol submit.
   - Pastikan aksesibilitas dasar (WCAG 2.1 AA): kontras teks memadai, fokus keyboard terlihat (`focus-visible:ring`), dan penanganan tombol `Esc` pada modal/drawer.

---

## 2. Design System & Token Visual (Tailwind CSS 4)

### 2.1 Palet Warna & Permukaan
| Peran | Kelas Tailwind | Penggunaan |
|---|---|---|
| Canvas / Background | `bg-slate-50` | Latar belakang utama aplikasi |
| Surface / Card | `bg-white border border-slate-200` | Kartu, tabel, modal, panel |
| Subtle Surface | `bg-slate-100` | Header tabel, background chip nonaktif, slot istirahat |
| Text Primary | `text-slate-900` | Judul, data utama |
| Text Secondary | `text-slate-600` | Label, metadata, deskripsi |
| Text Muted | `text-slate-400` | Placeholder, jam/icon sekunder |
| Primary Brand | `bg-indigo-600 hover:bg-indigo-700 text-white` | CTA utama, tab aktif, fokus ring |
| Destructive | `bg-rose-600 hover:bg-rose-700 text-white` | Hapus permanen, kosongkan jadwal, batal |

### 2.2 Warna Semantik Status (Wajib Konsisten Global)

**Status Kehadiran (Jurnal, Absensi, Rekap, Export Preview):**
- `HADIR`: `bg-emerald-50 text-emerald-700 border-emerald-200`
- `SAKIT`: `bg-sky-50 text-sky-700 border-sky-200`
- `IZIN`: `bg-amber-50 text-amber-700 border-amber-200`
- `ALPA`: `bg-rose-50 text-rose-700 border-rose-200`
- `DISPENSASI`: `bg-violet-50 text-violet-700 border-violet-200`

**Status Jurnal / Slot Jadwal:**
- `Belum diisi`: `bg-amber-50 text-amber-800 border-amber-300`
- `Sudah diisi`: `bg-emerald-50 text-emerald-800 border-emerald-300`
- `Hari Libur (affects_journal)`: `bg-slate-100 text-slate-600 border-slate-300`
- `BREAK` / `PRAYER` di kalender: `bg-slate-100/80 text-slate-500 border-dashed border-slate-300`

**Mode Asesmen (Penilaian):**
- `FORMATIF`: aksen `blue-600` (`bg-blue-50 text-blue-700`)
- `SUMATIF`: aksen `purple-600` (`bg-purple-50 text-purple-700`)

### 2.3 Tipografi & Kepadatan
- Font utama: **Plus Jakarta Sans** atau **Inter**.
- Wajib gunakan `tabular-nums` pada **semua kolom jam, nomor JP, NISN, angka persentase, dan nilai siswa**.
- **Desktop Data Tables:** `text-sm`, cell padding `py-2 px-3`.
- **Mobile Interactive Controls:** Minimal tinggi `h-11` (`44px`), ukuran font input minimal `text-base` (`16px`) untuk mencegah auto-zoom di iOS.

---

## 3. Arsitektur Navigasi & App Shell

### 3.1 Role-Adaptive Navigation
- **Role `GURU` murni:**
  - *Mobile (`< md`):* Gunakan **Bottom Navigation Bar** sticky dengan 4 tab utama:
    1. `Hari Ini` (`/dashboard`)
    2. `Jadwal` (`/jadwal`)
    3. `Jurnal` (riwayat & akses cepat)
    4. `Nilai` (modul penilaian)
    - Profile / Ganti Password / Logout ditempatkan di avatar pojok kanan atas.
  - *Desktop (`>= md`):* Sidebar ramping (`w-60`) hanya berisi 4–5 menu guru.
- **Role `WAKA_KURIKULUM` & `ADMIN`:**
  - Gunakan **Collapsible Sidebar** yang dikelompokkan dengan *section heading* kecil (`text-xs font-semibold uppercase tracking-wider text-slate-400`):
    - **Operasional:** Dashboard, Monitoring Jurnal, Rekap Absensi
    - **Akademik:** Kalender Akademik, Susunan Jam, Kurikulum, Jadwal & Editor, Generate Jadwal
    - **Penilaian:** Kategori & Skema, Daftar & Finalisasi Nilai
    - **Master & Sistem (Admin):** Master Data, Naik Kelas, Audit Log
- **Multi-Role (`WAKA_KURIKULUM` + `GURU`):**
  - Tetap tampilkan sidebar lengkap, namun di `/dashboard` pisahkan menjadi 2 zona vertikal tegas: **Zona 1: Jadwal Mengajar Saya Hari Ini** (atas) dan **Zona 2: Monitoring Coverage Sekolah** (bawah).

---

## 4. Spesifikasi Redesain Per Halaman & Alur Kritis

### 4.1 `/dashboard` — Context-First Dashboard
- **Untuk Guru:**
  - Tampilkan tanggal hari ini (format Indonesia, zona `Asia/Jakarta`) di header.
  - Jika hari libur (`affects_journal = true`), tampilkan *banner* informasi libur yang ramah dan tenang.
  - Daftar jadwal hari ini ditampilkan sebagai **kartu vertikal yang mudah diketuk**:
    - Kiri: Rentang jam (`tabular-nums`), e.g. `07:00–08:30` dan `JP 1–2`.
    - Tengah: Nama Mapel (bold) + Nama Kelas.
    - Kanan/Bawah: Badge status + tombol aksi langsung (`Isi Jurnal` untuk primary amber/indigo jika belum diisi; `Lihat / Edit` sekunder jika sudah diisi).
- **Untuk Waka / Admin:**
  - Baris atas: 4 KPI card ringkas (*Total Slot*, *Sudah Diisi*, *Belum Diisi*, *Coverage %*). Jika hari libur, tampilkan `N/A` pada coverage dan sembunyikan daftar belum diisi.
  - Di bawahnya: Daftar slot belum diisi dengan filter cepat (Kelas, Mapel, Guru) dan tombol aksi cepat **"Tandai Libur"**.

### 4.2 `/jadwal` — Kalender Responsif & Editor Interaktif
- **Tampilan Guru / Read-only:**
  - *Mobile:* **Sticky Horizontal Day Tabs** (Senin, Selasa, ...). Isi di bawahnya adalah timeline vertikal untuk hari terpilih.
  - *Desktop/Tablet:* Satu baris per hari dengan kolom jam sesuai susunan hari tersebut.
  - Slot `BREAK` dan `PRAYER` harus berpenampilan tipis/tenang agar mata langsung fokus ke blok `LESSON`.
- **Workspace Editor (Admin / Waka — Desktop):**
  - Gunakan layout **Split-Pane**:
    - **Area Kiri/Tengah:** Grid jadwal interaktif dengan warna pastel tipis per mapel.
    - **Panel Kanan (Collapsible Inspector):** Memiliki 2 tab:
      1. `Detail Blok`: Form ubah JP/guru/mapel/ruang, pecah/gabung, hapus.
      2. `Perlu Perhatian`: Daftar temuan analitik live (slot kosong, guru overload, JP kurang). Klik temuan langsung menyorot sel terkait di grid.
  - **Floating Bottom Action Bar (Staged Changes):** Hanya muncul ketika ada perubahan yang belum disimpan. Menampilkan jumlah perubahan, tombol `Undo`, `Redo`, `Batal`, dan `Simpan Batch`.

### 4.3 `/jadwal/generate` — Readiness & Draft Preview
- **Sebelum Generate (Readiness Checklist):**
  - Tampilkan daftar cek vertikal dengan ikon status tegas (`✓` hijau, `!` kuning warning, `✕` merah error).
  - Setiap baris error wajib memiliki **tautan langsung** (*deep link*) ke halaman perbaikan (mis. ke `/kurikulum` atau `/jadwal/jam`).
  - Jika ada error, tombol **Generate Pratinjau** di-disable dan tampilkan pesan error terakhir secara jelas.
- **Pratinjau Draft:**
  - Tampilkan *alert bar* di atas: *"Mode Pratinjau (DRAFT) — Jadwal aktif belum berubah."* beserta tombol `Commit ke Jadwal Aktif` dan `Batalkan Draft`.

### 4.4 Form Jurnal & Absensi (Target < 2 Menit)
- **Header Ringkas (Sticky di atas pada mobile):** Menampilkan Mapel, Kelas, Tanggal, dan Jam JP (tidak perlu diedit ulang).
- **Field Jurnal:**
  - `Materi` (input/textarea ringkas, auto-grow).
  - `Aktivitas` (input/textarea ringkas).
  - `Catatan` (opsional, bisa ditaruh di accordion *"Tambah catatan opsional"* agar form terlihat pendek).
- **Absensi Exception-Based:**
  - Default semua siswa `HADIR`. Jangan render dropdown penuh pada setiap baris.
  - Tampilkan daftar siswa dengan nama jelas dan **segmented pill ringkas**: `H` | `S` | `I` | `A` | `D` (minimal touch target `44px` secara keseluruhan/nyaman diketuk).
  - Opsional: Sediakan kotak pencarian nama siswa cepat di atas daftar.
- **Sticky Bottom Action Bar (Mobile):**
  - Bar menempel di bawah layar berisi ringkasan live: *"32 H • 1 S • 1 A"* + tombol submit full-width **"Simpan Jurnal & Absensi"** dengan loading state (`pending`).

### 4.5 Modul Penilaian (`/nilai`)
- **Form Buat Asesmen:**
  - Pilih mode **`FORMATIF`** atau **`SUMATIF`** menggunakan 2 kartu pilihan besar (*radio cards*) sebelum menampilkan dropdown kategori yang sudah terfilter otomatis.
- **Input Nilai Siswa:**
  - *Desktop:* Matriks/tabel dengan **Sticky First Column** (No + Nama Siswa tetap terlihat saat scroll horizontal). Beri sorotan warna halus (`bg-rose-50/60`) untuk nilai di bawah KKTP.
  - *Mobile:* Tampilan daftar 1 asesmen per layar dengan `<input type="number" inputmode="decimal" />` agar numpad langsung muncul.
- **Finalisasi & Bloker:**
  - Tampilkan banner status tegas: `DRAFT`, `FINAL`, atau `LOCKED`.
  - Jika finalisasi diblokir karena ada nilai kosong, tampilkan tombol **"Filter siswa belum dinilai"** agar guru/waka tidak perlu mencari manual.
  - Tombol **Download Excel (.xlsx)** hanya aktif pada status `FINAL`/`LOCKED`.

### 4.6 Master Data, Naik Kelas & Aksi Destruktif
- **Tabel Master Data:**
  - Selalu sertakan: search bar server-side, filter status (Aktif / Nonaktif / Semua), dan pagination jelas (default 20 baris).
  - Gunakan badge `Nonaktif` (`bg-slate-100 text-slate-600`) pada baris yang di-nonaktifkan.
  - Sediakan **Empty State** yang ramah jika hasil pencarian/filter kosong (lengkap dengan tombol "Reset Filter").
- **Aksi Berisiko Tinggi (`Hapus Permanen`, `Kosongkan Jadwal`, `Commit Naik Kelas`, `Unlock Nilai`):**
  - Wajib melalui **Confirmation Modal** yang merangkum dampak angka (*dry-run summary*, contoh: *"420 siswa akan naik kelas, 140 lulus"*).
  - Untuk `Unlock Nilai`, wajib ada input **Alasan Unlock** sebelum tombol konfirmasi aktif.

---

## 5. Checklist Refactoring untuk AI Assistant

Saat Anda diminta meredesain halaman atau komponen tertentu, ikuti urutan cek berikut:
1. Periksa apakah halaman ini termasuk **Guru (Mobile-first)** atau **Admin/Waka (Desktop-first)**.
2. Terapkan **palet warna semantik** dan `tabular-nums` dari Bagian 2.
3. Pastikan tidak ada penambahan dependency Radix UI atau `react-hook-form`.
4. Pastikan setiap tombol submit di dalam `<form>` menangani state `pending` (`useActionState` / `useFormStatus`) untuk mencegah *double submit*.
5. Pastikan *loading state* (skeleton ringan) dan *empty state* yang informatif tersedia untuk daftar data.
6. Pastikan layout responsif tidak menyebabkan *horizontal overflow* yang merusak tampilan mobile (`< 768px`).