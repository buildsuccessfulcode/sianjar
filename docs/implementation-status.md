# Implementation Status — SiJAR

Terakhir diperbarui: 2027-01-02. Perbarui setiap menyelesaikan milestone. Detail setup/seed: `README.md`; riwayat verifikasi: `docs/ARCHIVE.md`.

## 1. Status Fitur

| Area | Status | Catatan ringkas |
|---|---|---|
| Fondasi Next.js 16 + Tailwind 4 | ✅ | App Router, Server Components, Server Actions |
| Dependency | ✅ | Patch/minor 2026-11-27; major `typescript`/`eslint` ditunda; `next-auth` v5 beta (arsip: `docs/ARCHIVE.md`) |
| Auth.js v5 Credentials + JWT | ✅ | Session 7 hari, multi-role, login generik, user nonaktif ditolak |
| Ubah password mandiri | ✅ | Verifikasi password lama, baru ≥8 karakter & beda, audit |
| RBAC matrix + ownership | ✅ | Matrix PRD; cek kepemilikan jurnal/jadwal/nilai |
| Schema + migration | ✅ | 30 tabel, enum, index, partial unique index |
| Seed pilot | ✅ | Detail ringkas: `README.md`; data 2026/2027 (18 guru, 6 kelas, 26 mapel, 109 blok, siswa dummy) |
| Master data CRUD | ✅ | Tahun ajaran, semester, jurusan, kelas, mapel, guru, siswa |
| Nonaktifkan & hapus permanen | ✅ | Nonaktif reversibel; hard delete guard relasi + audit; jurnal/absensi/nilai final tidak dihapus |
| Reset password guru | ✅ | Admin reset ke `test1234`, konfirmasi + audit |
| Enrollment manual | ✅ | Satuan/massal, edit kelas/status, pindah kelas massal, ubah status massal, reaktivasi, validasi tahun kelas |
| Mapping guru–mapel | ✅ | Tambah/hapus + mapping massal satu guru banyak mapel |
| Jadwal CRUD + validasi bentrok | ✅ | Overlap guru/kelas, mapping mapel, ownership; batch save editor transaksional; **Kosongkan Jadwal** per semester (soft delete, ditolak jika ada jadwal ber-jurnal, audit `schedule.delete_all`) |
| Editor jadwal interaktif (Admin/Waka) | ✅ | Split-pane: sidebar kelas/guru, grid mingguan pastel per mapel, inspector kanan collapsible 2 tab (Detail Blok / Perlu Perhatian), klik blok/slot, tambah, pindah (klik+drag), tukar blok durasi sama, ubah JP/mapel/guru/kelas/ruang, pecah/gabung/hapus, staged + floating bottom bar (Undo/Redo/Batal/Simpan Batch), validasi klien/server; metrik coverage/JP/capacity, panel Perlu Perhatian (bentrok, slot kosong, overload, JP target vs aktual, pola sesi Global/Override vs aktual, jadwal di luar kurikulum); commit generate redirect `/jadwal` |
| Susunan jam & istirahat | ✅ | `time_slots` per hari: LESSON/BREAK/PRAYER; seed contoh; salin hari; hari aktif per semester |
| Hari aktif per semester | ✅ | `semester_days` 7 baris, default Senin–Jumat, toggle dengan proteksi jadwal |
| Kurikulum kelas | ✅ | `class_subjects` (JP) + `teaching_assignments` (JP guru + override `session_sizes`) + `session_patterns` (katalog global per JP guru, tabel modal banyak pola per baris); tambah mapel massal, import Excel per tahun, validasi total, modal gabungan ubah JP+guru+sesi, migrasi data lama → katalog global lalu reset otomatis |
| Generator jadwal | ✅ | Readiness checklist ✓/!/✕ + deep-link blokir jika JP efektif kelas ≠ kapasitas `/jadwal/jam`; assignment pola global/override strict blok utuh + beda hari; JP tanpa pola → fallback fleksibel + warning; heuristik greedy/restart/repair → CP-SAT (`or-tools-wasm`) hard constraint tiap slot, pemilihan opsi pola + penalti; tolak `INFEASIBLE`/`UNKNOWN` + diagnosa relaksasi; commit coverage penuh; draft `schedule_runs` simpan `selectedPatterns` + analitik + alert bar mode DRAFT; error terakhir `schedule_generation_errors` + audit `schedule.run.failed`; hapus riwayat `DRAFT`/`CANCELLED`; pratinjau per kelas/hari `X/Y JP` |
| Kalender akademik | ✅ | `semester_calendar_events` rentang tanggal, validasi overlap, state libur dashboard & monitoring |
| Penilaian siswa | ✅ P0 | Kategori bermode wajib, skema bobot per semester+mapel, radio cards asesmen formatif/sumatif filter kategori, banner status DRAFT/FINAL/LOCKED, rekap komponen sticky + highlight KKTP + filter belum dinilai, grid nilai sticky + `inputmode=decimal`, finalisasi snapshot, lock/unlock via modal wajib alasan, audit, unduh nilai akhir `.xlsx` setelah `FINAL`/`LOCKED` |
| Rapor / akses siswa-orang tua | ⛔ di luar scope | Rapor dicetak/diinput di luar aplikasi; tersedia rekap nilai akhir per kelas |
| Rekap nilai per kelas | ✅ P1 | Matriks semua mapel per kelas dari snapshot finalisasi; sheet Status Finalisasi + Detail Komponen; Admin/Waka semua kelas, wali kelas kelasnya; `.xlsx` |
| Copy jadwal & jam | ✅ P1 | Pilih semester sumber, salin jam jika tujuan kosong, mapping kelas naik tingkat, lewati bentrok, audit; shortcut salin jam di `/jadwal/jam` |
| Kalender jadwal responsif | ✅ | Guru: grid baris per hari + tab hari mobile; Admin/Waka: editor interaktif |
| Export jadwal Excel matriks | ✅ P1 | `.xlsx` satu sheet: hari/jam + pasangan Mapel–Guru per kelas, baris istirahat/sholat merge, label hari vertikal, kolom `CEK GURU` rumus `DUPLIKAT` + conditional formatting; Admin/Waka `manage:jadwal` |
| Jurnal + absensi atomik | ✅ | Satu transaksi, exception-based; UI segmented pill H/S/I/A/D, pencarian siswa, catatan accordion, sticky bottom action bar |
| Dashboard guru | ✅ | Header tanggal, jadwal hari ini (kartu vertikal jam aktual + JP + status + tombol aksi), banner libur |
| Monitoring Waka/Admin | ✅ | 4 KPI, coverage `N/A` saat libur, daftar belum diisi dengan filter cepat kelas/mapel/guru, aksi cepat Tandai Libur |
| Riwayat/detail jurnal | ✅ | Daftar hadir lengkap, statistik, filter/sort/group/pagination |
| Rekap absensi + Excel analitik | ✅ | Filter tanggal/kelas/mapel, batas guru, sheet ringkasan/per kelas/per mapel/kelas-mapel/detail siswa/siswa-mapel/metodologi |
| Naik kelas | ✅ | Pratinjau, commit atomik via modal konfirmasi dry-run (total/naik/lulus/tinggal), cancel, audit |
| Audit log | ✅ | Jadwal, promosi, aktivasi tahun/semester, ubah password, penilaian; Admin dapat hapus tunggal/hasil filter/purge retensi (`delete:audit_log`) dengan audit `audit.delete`/`audit.purge` |
| Responsive AppShell + role-adaptive nav | ✅ | Semua role: bottom nav 4 tab + `Menu` (drawer full-menu identik desktop) di `< lg`; desktop `lg+`: guru murni sidebar ramping `w-60`, Admin/Waka/multi-role sidebar collapsible ber-section (Operasional/Akademik/Penilaian/Master & Sistem) |
| Redesain UI/UX (panduan redesain) | ✅ | Font Plus Jakarta Sans, token warna & status semantik konsisten, `tabular-nums`, tabel desktop rapat `py-2 px-3`, kontrol mobile `h-11 text-base`; dashboard multi-role dua zona, monitoring filter cepat, holiday coverage `N/A`; form jurnal sticky header + accordion catatan + segmented pill H/S/I/A/D + search + sticky bottom bar; editor jadwal split-pane pastel + inspector collapsible 2 tab + floating staged bar; generate checklist readiness ✓/!/✕ deep-link + alert bar draft; penilaian radio cards mode + banner status + filter belum dinilai + sticky kolom + highlight KKTP + `inputmode=decimal`; modal konfirmasi promosi (dry-run) & unlock beralasan; empty state master + Reset Filter |
| Branding & ikon | ✅ | Logo SVG (mark+lockup), favicon ICO, apple-touch-icon, ikon PWA 192/512+maskable, manifest, sidebar/login; font Plus Jakarta Sans |
| Empty state master data | ✅ | `TableEmptyRow` dengan tombol Reset Filter di tabel master; badge `Nonaktif` netral |
| Toast & modal | ✅ | Toast global kanan atas (di atas modal), form tambah/edit modal, konfirmasi modal |
| Bantuan in-app | ✅ | Tooltip sidebar + popover “Cara kerja halaman ini” di header |
| Cache Components | ⛔ sengaja dimatikan | Dashboard dynamic |
| Pencarian/filter/sorting server-side | ✅ | Master, jadwal, jurnal, rekap, audit, promosi |
| Pagination server-side + per-page | ✅ | Default 20, opsi 10/20/50/100 |
| Tabel non-paginated tinggi terbatas | ✅ | Max-height `65vh` + sticky header (kehadiran jurnal, rekap nilai, input nilai, kelas-mapel, kurikulum, kalender, pratinjau promosi, rekap per kelas) |
| Grouping daftar | ✅ | Jadwal per hari, jurnal per tanggal, rekap per kelas, jam per jenis |
| Bulk aksi | ✅ | Enrollment massal + status massal; mapping mapel massal; status aktif/nonaktif siswa massal |
| Import Excel siswa | ✅ P1 | Template `.xlsx` + kolom Kelas opsional, import + enrollment transaksional, validasi baris, audit |
| Import Excel kurikulum | ✅ | Template `.xlsx` (Kelas, Kode Mapel, Nama Mapel, JP), cocokkan kelas tahun terpilih + kode mapel aktif, duplikat dijumlahkan, upsert `class_subjects` transaksional dengan proteksi JP guru, audit, template ber-permission |
| Download Excel siswa & guru | ✅ | Route handler `.xlsx` mengikuti filter aktif (tahun ajaran, kelas, gender, status, enrollment, mapel, pencarian) + urutan tampilan; tanpa pagination |
| Override promosi per siswa | ❌ P1 | Mapping per kelas; backend mendukung status per enrollment |
| Edit jurnal window 7 hari | ❌ P1 | Saat ini tanpa batas |

## 2. Batasan dan Gap

1. **Promosi**: mapping per kelas; belum ada UI override per siswa (enum `TRANSFERRED`/`DROPPED_OUT` didukung backend).
2. **Rekap absensi**: halaman hanya menampilkan siswa dengan ≥1 catatan tidak hadir; export memuat seluruh siswa aktif kelas bersesi (termasuk selalu hadir).
3. **Metrik kehadiran**: `attendance_records` hanya ketidakhadiran; kehadiran = sesi × siswa aktif − ketidakhadiran memakai enrollment saat laporan dibuat; siswa pindah/keluar di tengah periode membuat angka historis sedikit berbeda.
4. **Validasi bentrok**: application layer, bukan exclusion constraint PostgreSQL; untuk konkurensi tinggi pertimbangkan `btree_gist`/advisory lock.
5. **Session**: JWT tidak dicek ulang ke DB tiap request; menonaktifkan user mencegah login baru, session lama valid sampai 7 hari.
6. **Import guru** belum ada; import siswa & kurikulum tersedia.
7. **Testing otomatis** belum ada; verifikasi typecheck/lint/build + uji manual.
8. **Notifikasi** hanya banner dashboard; belum ada notifikasi in-app persisten.
9. **UI primitives** lokal, bukan paket shadcn/ui/Radix; seluruh dialog/konfirmasi memakai komponen `Modal`/`ConfirmSubmit` (tanpa `window.confirm`).
10. **Timezone**: tanggal hari ini `Asia/Jakarta`; server & DB harus konsisten date string.
11. **Filter status master**: nonaktifkan master (jurusan/kelas/mapel/kategori) hanya ubah `is_active`; baris lama yang terlanjur soft-deleted sebelum perubahan tetap tersembunyi (belum ada filter Arsip/Pulihkan; perlu script restore).
12. **Susunan jam**: per hari; belum ada pola per pekan (pekan ujian) atau salin jam ke seluruh hari sekaligus selain per hari.
13. **Kalender**: menampilkan jadwal per hari; belum menampilkan status jurnal per tanggal (lihat di dashboard/jurnal).
14. **Generator**: heuristik + CP-SAT hard constraint tiap slot; pola Global/override strict blok utuh, total sesuai JP, beda hari; JP tanpa pola → fallback fleksibel + warning; total JP kelas wajib = kapasitas; konfigurasi infeasible ditolak + diagnosa relaksasi. Belum ada optimasi preferensi guru/jam lengkap, batas pertemuan per hari, larangan jam terakhir, ketersediaan guru, ruang, atau menimpa jadwal lama yang belum berjurnal. CP-SAT sinkron `timeLimitSeconds` (default 20) untuk Vercel Hobby.
15. **Kalender akademik**: berbasis tanggal, bukan pola mingguan; penandaan retroaktif tidak menghapus jurnal dan tidak mengubah rekap; coverage historis tidak disimpan snapshot.
16. **Nomor jam**: `schedules.period_start/period_end` harus merujuk nomor jam hari jadwal; jika tidak ada, kalender memakai perkiraan slot terdekat.
17. **Bulk lintas halaman**: seleksi massal enrollment hanya baris halaman aktif, belum lintas hasil filter.
18. **Dependency major tertunda**: `typescript` 5→7 dan `eslint` 9→10 belum upgrade; `next-auth` tetap v5 beta.
19. **Penilaian — remedial**: `remedial_score` ada, belum dipakai rumus/UI input remedial.
20. **Penilaian — predikat/deskripsi**: `kktp` tersimpan di skema, predikat/deskripsi rapor belum dihitung/diisi otomatis.
21. **Penilaian — rapor**: cetak/PDF rapor & akses siswa/orang tua di luar scope; `/nilai/rekap` menyediakan matriks nilai akhir per kelas untuk input rapor eksternal.
22. **Penilaian — absensi**: total sesi dari seluruh jurnal kelas-mapel semester; siswa masuk tengah semester dapat punya angka kehadiran lebih rendah (sesi sebelum enrollment ikut dihitung).
23. **Penilaian — co-teaching**: satu asesmen satu `teacher_id`; guru tim belum didukung penuh; Waka/Admin dapat finalisasi, input nilai ikut jadwal masing-masing guru.
24. **Penilaian — import/export**: import nilai Excel belum ada; rekap semua mapel per kelas via `/nilai/rekap`; export nilai akhir per kelas-mapel hanya snapshot `FINAL`/`LOCKED`.
25. **Penilaian — testing**: rumus dipisah di `lib/grading/calculate.ts`; unit test otomatis belum ada.

## 3. Next Steps

1. Uji dengan Neon nyata; perbaiki error runtime/migration.
2. Tambah override promosi per siswa (P1).
3. Tambah window edit jurnal 7 hari (P1).
4. Tambah import Excel guru (P1).
5. Tambah unit test `lib/date.ts`, `lib/pagination.ts`, `lib/permissions.ts`, `data-access/promotions.ts`, `lib/schedule-generator/engine.ts`, `data-access/curriculum.ts`, `data-access/calendar.ts`, `lib/grading/calculate.ts` (bobot, komponen kosong, kebijakan absensi, pembulatan).
6. Perluas audit ke perubahan master data yang belum tercakup.
7. Tambah filter **Arsip** + **Pulihkan** untuk data yang terlanjur soft-deleted sebelum kebijakan Nonaktif baru.
8. Tambah tampilan kalender berbasis tanggal (minggu tertentu + status jurnal) dan penanda libur pada kalender jadwal.
9. Tambah seleksi massal lintas halaman dan export hasil filter pada tabel master.
10. (Di luar scope) Halaman rapor siswa/kelas, predikat/deskripsi, cetak PDF, akses orang tua; aplikasi berhenti di rekap nilai akhir per kelas untuk input rapor eksternal.
11. Tambah import nilai, rekap semua mapel per kelas untuk wali kelas, dan dukungan guru tim (co-teaching) bila dibutuhkan.
12. Evaluasi remedial otomatis dan integrasi nilai ke promosi/kelulusan setelah kebijakan sekolah final.
