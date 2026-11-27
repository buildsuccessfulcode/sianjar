# Implementation Status — SiJAR

Terakhir diperbarui: 2026-11-27.

Dokumen ini mencatat apa yang sudah diimplementasikan, apa yang belum, dan batasan yang diketahui. Perbarui setiap menyelesaikan milestone.

---

## 1. Ringkasan

| Area | Status | Catatan |
|---|---|---|
| Fondasi Next.js 16 + Tailwind 4 | ✅ | App Router, Server Components, Server Actions |
| Pemeliharaan dependency | ✅ | Audit 2026-11-27: patch/minor diperbarui; major (`typescript`, `eslint`) ditunda, lihat `architecture.md` §1 |
| Auth.js v5 Credentials + JWT | ✅ | Session 7 hari, multi-role, login generik |
| Ubah password mandiri | ✅ | Verifikasi password lama, password baru minimal 8 karakter, audit log |
| RBAC matrix + ownership checks | ✅ | Permission matrix, cek kepemilikan jurnal/jadwal |
| Schema database + migration | ✅ | 23 tabel, enum, index, partial unique index |
| Seed data pilot | ✅ | Excel 2026/2027: 18 guru, 6 kelas, 26 mapel, 109 blok jadwal, siswa dummy |
| Master data CRUD | ✅ | Tahun ajaran, semester, jurusan, kelas, mapel, guru, siswa |
| Reset password guru | ✅ | Admin reset ke `test1234` dari daftar guru, dengan konfirmasi + audit |
| Enrollment manual | ✅ | Create satuan/massal, edit kelas/status, pindah kelas massal, ubah status massal, reaktivasi, validasi tahun kelas |
| Mapping guru–mapel | ✅ | Tambah/hapus mapping + mapping massal satu guru banyak mapel |
| Jadwal CRUD + validasi bentrok | ✅ | Overlap guru/kelas, mapping mapel, ownership |
| Susunan jam & istirahat | ✅ | `time_slots` per hari: LESSON/BREAK/PRAYER, hari aktif per semester |
| Hari aktif per semester | ✅ | `semester_days` 7 baris, default Senin–Jumat, toggle dengan proteksi jadwal |
| Kurikulum kelas | ✅ | `class_subjects` (JP mapel per kelas) + `teaching_assignments` (pembagian JP guru), tambah mapel massal via checklist, validasi total |
| Generator jadwal | ✅ | Readiness, engine greedy + randomized restart, draft `schedule_runs`, pratinjau/commit/cancel |
| Kalender akademik | ✅ | `semester_calendar_events` rentang tanggal, validasi overlap, state libur di dashboard & monitoring |
| Copy jadwal & jam | ✅ P1 | Pilih semester sumber, salin jam per hari jika tujuan kosong, mapping kelas naik tingkat, lewati bentrok, audit |
| Kalender jadwal responsif | ✅ | Grid baris per hari; setiap hari memakai susunan jamnya sendiri; tab hari mobile; pemilih kelas/guru |
| Jurnal + absensi atomik | ✅ | Satu transaksi, exception-based attendance |
| Dashboard guru | ✅ | Jadwal hari ini + status jurnal |
| Monitoring Waka/Admin | ✅ | Coverage, daftar belum diisi, filter |
| Riwayat/detail jurnal | ✅ | Daftar hadir lengkap, statistik |
| Rekap absensi + Excel analitik | ✅ | Filter tanggal/kelas/mapel, batas guru, sheet ringkasan/per kelas/per mapel/kelas-mapel/detail siswa/siswa-mapel |
| Naik kelas | ✅ | Pratinjau, commit atomik, cancel, audit |
| Audit log | ✅ | Jadwal, promosi, aktivasi tahun/semester, ubah password |
| Responsive AppShell | ✅ | Sidebar desktop, drawer mobile |
| Toast & modal feedback | ✅ | Toast global, form tambah/edit di modal, konfirmasi aksi di modal |
| Cache Components | ⛔ sengaja dimatikan | Dashboard dynamic |
| Pencarian, filter, sorting server-side | ✅ | Master, jadwal, jurnal, rekap, audit, promosi |
| Pagination server-side + per-page | ✅ | Default 20, opsi 10/20/50/100 |
| Grouping daftar | ✅ | Jadwal per hari, jurnal per tanggal, rekap per kelas, jam per jenis |
| Bulk aksi | ✅ | Enrollment massal + ubah status massal; mapping mapel massal; status aktif/nonaktif siswa massal |
| Import Excel siswa | ✅ P1 | Template `.xlsx` + kolom Kelas opsional, import siswa + enrollment transaksional, validasi baris, audit |
| Override promosi per siswa | ❌ P1 | Mapping per kelas; backend mendukung status per enrollment |
| Edit jurnal window 7 hari | ❌ P1 | Saat ini tanpa batas |

---

## 2. File Map

### Auth & shell

- `lib/auth.ts` — konfigurasi Auth.js.
- `lib/dal.ts` — `getCurrentUser`, `requirePermission`, `assertPermission`.
- `lib/permissions.ts` — permission matrix.
- `types/next-auth.d.ts` — augmentasi session/JWT.
- `app/(auth)/login/*` — halaman dan form login.
- `app/api/auth/[...nextauth]/route.ts` — handler Auth.js.
- `components/domain/app-shell.tsx` — navigasi per role.
- `app/(app)/layout.tsx` — guard session + shell.
- `app/(app)/actions.ts` — logout.
- `app/(app)/akun/password/*` — halaman + server action ubah password.

### Database

- `db/schema/enums.ts`
- `db/schema/auth.ts`
- `db/schema/academic.ts`
- `db/schema/curriculum.ts` — `class_subjects`, `teaching_assignments`
- `db/schema/scheduling.ts` — jadwal, jurnal, absensi, `time_slots` per hari, `semester_days`, `schedule_runs`, `semester_calendar_events`
- `db/schema/audit.ts`
- `db/schema/index.ts`
- `db/seed.ts`
- `drizzle/0000_*.sql` — migration awal.
- `drizzle/0002_*.sql` — hari aktif, jam per hari, kurikulum, generator, kalender (termasuk backfill).
- `lib/db.ts` — lazy HTTP dan Pool.
- `lib/audit.ts` — helper audit.
- `lib/excel/students.ts` — template dan parser import siswa `.xlsx`.
- `lib/excel/attendance-recap.ts` — builder workbook laporan analitik rekap absensi (ringkasan, per kelas, per mapel, kelas–mapel, detail siswa, siswa–mapel, metodologi).
- `app/(app)/admin/siswa/template/route.ts` — unduh template import siswa.
- `app/(app)/rekap/absensi/export/route.ts` — unduh laporan rekap absensi `.xlsx`.

### Data access

- `data-access/master.ts` — master data + enrollment + mapping.
- `data-access/schedules.ts` — jadwal, monitoring, form context, copy jadwal + susunan jam antar semester.
- `data-access/time-slots.ts` — susunan jam per hari, istirahat, sholat, validasi overlap, seed/salin per hari.
- `data-access/semester-days.ts` — hari aktif per semester + proteksi nonaktif hari berjadwal.
- `data-access/curriculum.ts` — JP mapel per kelas, pembagian guru, validasi total JP.
- `data-access/schedule-generation.ts` — readiness, draft run, commit/cancel, validasi ulang saat commit.
- `data-access/calendar.ts` — event libur/ujian, lookup tanggal, hitung jurnal dalam rentang.
- `data-access/journals.ts` — simpan jurnal, detail, rekap (paged, total, per kelas, analitik per kelas/mapel/siswa).
- `data-access/promotions.ts` — pratinjau, commit, cancel, riwayat.
- `data-access/account.ts` — ubah password akun sendiri.
- `data-access/audit.ts` — list audit.

### UI

- `components/ui/*` — primitives lokal: button, card, form, badge, table, alert, stat, action-form, confirm-submit, submit-button, toast, flash-toast, modal, modal-form, filter-bar, search-field, sortable-head, sort-links, pagination, list-query-hidden.
- `lib/pagination.ts` — parse page/perPage/sort, normalisasi metadata pagination, builder URL list.
- `components/domain/attendance-form.tsx` — form jurnal + absensi client.
- `components/domain/schedule-card.tsx` — kartu jadwal guru.
- `components/domain/teaching-calendar.tsx` — kalender baris per hari, tiap hari memakai jam sendiri.
- `lib/schedule-generator/engine.ts` — engine murni: greedy, penalty, randomized restart, merge blok berurutan.
- `lib/schedule-generator/types.ts` — tipe input/output generator.
- `components/domain/bulk-class-subjects-form.tsx` — checklist mapel + JP per baris untuk tambah massal.
- `app/(app)/kurikulum/*` — halaman + action JP mapel (satuan & massal) & pembagian guru.
- `app/(app)/jadwal/generate/*` — halaman + action readiness, pratinjau, commit/cancel.
- `app/(app)/kalender-akademik/*` — halaman + action event kalender dan aksi cepat tandai libur.

### Routes

| Route | Akses |
|---|---|
| `/login` | publik |
| `/dashboard` | semua user login |
| `/akun/password` | semua user login |
| `/jadwal` | semua (guru: jadwal sendiri; Admin/Waka: kelola semua) |
| `/jadwal/jam` | Admin, Waka (`manage:jadwal`) |
| `/jadwal/generate` | Admin, Waka (`manage:jadwal`) |
| `/kurikulum` | Admin, Waka (`manage:kurikulum`) |
| `/kalender-akademik` | Admin, Waka (`manage:kalender_akademik`) |
| `/jurnal` | semua (guru: milik sendiri) |
| `/jurnal/isi/[scheduleId]` | guru pemilik atau Admin |
| `/jurnal/[id]` | guru pemilik, Admin, Waka |
| `/rekap/absensi` | semua (guru: kelas diajar) |
| `/rekap/absensi/export` | route handler Excel (`.xlsx`) |
| `/guru-mapel` | Admin, Waka |
| `/promosi` | Admin (commit), Waka (preview) |
| `/audit` | Admin, Waka |
| `/admin/*` | Admin |

---

## 3. Environment dan Menjalankan

```bash
cp .env.example .env.local
# isi DATABASE_URL dan AUTH_SECRET
npm install
npm run db:migrate
npm run db:seed
npm run dev
```

Generate ulang migration setelah mengubah schema:

```bash
npm run db:generate
npm run db:migrate
```

Akun seed (password default `Admin123!`, dapat diubah lewat env):

| Email | Role |
|---|---|
| `admin@sekolah.sch.id` | ADMIN |
| `waka@sekolah.sch.id` | WAKA_KURIKULUM + GURU |
| `aan@sekolah.sch.id` … `zalfa@sekolah.sch.id` | GURU (18 akun, pola `<nama>@sekolah.sch.id`) |
| `purwana@sekolah.sch.id` | GURU (wali kelas 10 TSM, tanpa jadwal mengajar) |

Email admin mengikuti `SEED_ADMIN_EMAIL` jika diisi (default `admin@sekolah.sch.id`); password mengikuti `SEED_ADMIN_PASSWORD` (default `Admin123!`).

Seed membuat tahun ajaran aktif 2026/2027, semester GANJIL aktif, 3 jurusan, 6 kelas (10/11 TSM/TKJ/LPB tanpa rombel), 26 mapel, 18 guru, 30 siswa dummy, hari aktif Senin–Jumat, 13 susunan jam (11 JP + 2 istirahat) direplikasi untuk hari 1–5, 109 blok jadwal, `class_subjects`/`teaching_assignments` yang diturunkan dari blok jadwal, dan satu jurnal contoh.

---

## 4. Verifikasi

Sudah dijalankan:

```bash
npm run typecheck   # lulus
npm run lint        # lulus (0 error)
npm run build       # lulus
npm run db:generate # migration 0001 time_slots berhasil dibuat
npm run db:seed     # seed Excel 2026/2027 dijalankan pada database terhubung
```

Build terakhir juga memverifikasi route `/jadwal`, `/jadwal/jam`, `/jadwal/generate`, `/kurikulum`, dan `/kalender-akademik`.

Generator & kalender (2026-11-27): `npm run db:generate` menghasilkan `drizzle/0002_*.sql` (ditambah backfill manual untuk `time_slots.day_of_week` dan `semester_days`). `npm run typecheck`, `npm run lint`, dan `npm run build` lulus. Migration belum dijalankan pada database nyata; jalankan `npm run db:migrate` lalu `npm run db:seed` pada database kosong untuk verifikasi alur penuh.

Audit dependency 2026-11-27 (Next.js `16.4.6`, React `19.3.1`, `@types/node` `^24`) juga lulus `typecheck`, `lint` (0 error), dan `build`. Detail paket yang diperbarui dan major yang ditunda ada di `architecture.md` §1 "Pemeliharaan dependency".

Seed sudah dijalankan pada database yang terhubung. Sebelum pilot, uji:

1. Login tiap role, termasuk akun guru hasil seed.
2. Alur jurnal end-to-end.
3. Commit/cancel promosi pada data uji.
4. Export Excel rekap absensi (buka di Excel/LibreOffice, cek formula persentase dan filter).

---

## 5. Batasan dan Gap

1. **Promosi**: mapping dihitung per kelas; belum ada UI override per siswa. Backend menyimpan status per enrollment dan enum sudah mendukung `TRANSFERRED`/`DROPPED_OUT`.
2. **Rekap absensi**: halaman hanya menampilkan siswa dengan minimal satu catatan tidak hadir. Export Excel memuat seluruh siswa aktif pada kelas yang memiliki sesi (termasuk yang selalu hadir) agar persentase kehadiran bisa dihitung.
3. **Metrik kehadiran**: `attendance_records` hanya menyimpan ketidakhadiran. Kehadiran dihitung sebagai sesi × siswa aktif dikurangi ketidakhadiran, memakai enrollment saat laporan dibuat; siswa yang pindah/keluar di tengah periode dapat membuat angka sedikit berbeda dari kondisi historis.
4. **Validasi bentrok**: dilakukan di application layer, bukan exclusion constraint PostgreSQL. Untuk konkurensi tinggi, pertimbangkan constraint `btree_gist` atau advisory lock.
5. **Session**: JWT tidak dicek ulang ke DB setiap request. Menonaktifkan user mencegah login baru, tetapi session lama tetap valid sampai 7 hari.
6. **Import guru** belum ada; import siswa sudah tersedia dalam format Excel.
7. **Testing otomatis** belum ada. Verifikasi saat ini typecheck, lint, build, dan uji manual.
8. **Notifikasi** hanya banner dashboard; belum ada notifikasi in-app persisten.
9. **UI primitives** lokal, bukan paket shadcn/ui/Radix. Dialog memakai `window.confirm`.
10. **Timezone**: tanggal hari ini memakai `Asia/Jakarta`; server dan DB harus konsisten menggunakan date string.
11. **Filter status master data**: aksi nonaktifkan guru/siswa mengubah `is_active` tanpa soft delete, sehingga baris tetap muncul pada filter Nonaktif. Baris lama yang sudah soft-deleted tetap dapat muncul pada filter Nonaktif dan dapat diaktifkan kembali melalui edit atau aksi massal siswa.
12. **Susunan jam**: sudah per hari; belum ada pola per pekan (mis. pekan ujian) atau penyalinan jam ke seluruh hari sekaligus selain per hari.
13. **Kalender**: menampilkan jadwal per hari, belum menampilkan status jurnal per tanggal. Status jurnal tetap dilihat di dashboard/jurnal.
14. **Generator**: heuristik greedy + restart, bukan solusi optimal. Belum mendukung ketersediaan/preferensi guru, ruang, double-period khusus, atau menimpa jadwal lama yang belum berjurnal.
15. **Kalender akademik**: berbasis tanggal, bukan pola mingguan. Penandaan retroaktif tidak menghapus jurnal dan tidak mengubah rekap absensi; coverage historis tidak disimpan sebagai snapshot.
16. **Nomor jam**: `schedules.period_start`/`period_end` harus mengacu nomor jam yang ada pada hari jadwal agar blok tampil pada posisi waktu yang tepat. Jika tidak ada, kalender memakai perkiraan slot terdekat.
17. **Bulk lintas halaman**: seleksi massal enrollment hanya berlaku untuk baris pada halaman aktif, belum lintas seluruh hasil filter.
18. **Dependency major tertunda**: `typescript` (5 → 7) dan `eslint` (9 → 10) belum di-upgrade karena butuh migrasi konfigurasi dan verifikasi terpisah. `next-auth` tetap di v5 beta (bukan v4 stable) sesuai keputusan arsitektur.

---

## 6. Next Steps yang Disarankan

1. Uji dengan Neon nyata dan perbaiki error runtime/migration.
2. Tambah override promosi per siswa (P1).
3. Tambah window edit jurnal 7 hari (P1).
4. Tambah import Excel guru (P1).
5. Tambah unit test untuk `lib/date.ts`, `lib/pagination.ts`, `lib/permissions.ts`, dan `data-access/promotions.ts`.
6. Pertimbangkan audit log untuk perubahan master data penting.
7. Tambah tampilan kalender berbasis tanggal (minggu tertentu + status jurnal) dan penanda libur pada kalender jadwal.
8. Tambah seleksi massal lintas halaman dan export hasil filter pada tabel master.
9. Tambah unit test untuk `lib/schedule-generator/engine.ts` dan data-access kurikulum/kalender.

