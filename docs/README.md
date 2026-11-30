# Dokumentasi SiJAR

Dokumen ini adalah sumber kebenaran (source of truth) proyek **SiJAR — Sistem Informasi Akademik Sekolah**. SiJAR mengelola jurnal mengajar, jadwal, absensi, penilaian siswa, kurikulum dan generator jadwal, kalender akademik, kenaikan kelas, serta audit log dalam satu tempat. Semua keputusan implementasi harus dapat ditelusuri ke salah satu dokumen di bawah. Jika perilaku aplikasi berubah, perbarui dokumen terlebih dahulu, lalu sesuaikan kode.

## Mulai cepat (hemat token)

Untuk tugas harian, baca **[agent-quick-reference.md](./agent-quick-reference.md)** lebih dulu. Isinya: perintah wajib, peta file, invariant, kebijakan Nonaktifkan/Hapus, gotcha, dan pola Server Action. Buka dokumen panjang di bawah hanya bila tugas menyentuh keputusan produk/data/arsitektur.

## Urutan baca

| Dokumen | Isi | Kapan dipakai |
|---|---|---|
| [agent-quick-reference.md](./agent-quick-reference.md) | Ringkasan operasional untuk agen/developer | **Default pertama** saat mulai tugas |
| [prd.md](./prd.md) | Tujuan produk, peran, user story, functional & non-functional requirements, roadmap | Menentukan **apa** yang dibangun dan **mengapa** |
| [database-concept.md](./database-concept.md) | Model data, constraint, index, transaksi, pola query | Menentukan **bagaimana data disimpan** |
| [ui-ux-concept.md](./ui-ux-concept.md) | Design token, information architecture, alur layar, komponen, state, aksesibilitas | Menentukan **bagaimana pengguna berinteraksi** |
| [architecture.md](./architecture.md) | Struktur folder, layer, pola auth/RBAC, server action, error handling, env, deploy | Menentukan **bagaimana kode disusun** |
| [implementation-status.md](./implementation-status.md) | Status milestone, checklist, gap yang diketahui, next step | Menentukan **apa yang sudah dan belum dikerjakan** |

## Dokumen diskusi

Dokumen berikut adalah catatan perencanaan. Keputusan yang sudah diambil dipindahkan ke dokumen source of truth di atas.

| Dokumen | Isi | Status |
|---|---|---|
| [rencana-penilaian-siswa.md](./rencana-penilaian-siswa.md) | Rencana modul nilai, pemetaan kurikulum, analisis kapasitas Neon Free, dan keputusan kebijakan penilaian | Diimplementasikan 2026-11-27; keputusan sudah dipindahkan ke dokumen source of truth |
| [rencana-generator-jadwal.md](./rencana-generator-jadwal.md) | Rencana generator jadwal, JP mapel per kelas, pembagian JP ke guru, hari aktif per semester, jam per hari, dan penanda hari libur | Diimplementasikan 2026-11-27; keputusan sudah dipindahkan ke dokumen source of truth |

## Aturan sinkronisasi

1. Perubahan fitur dimulai dari `prd.md`.
2. Perubahan model data wajib disertai update `database-concept.md` dan migration Drizzle.
3. Perubahan alur/komponen UI wajib disertai update `ui-ux-concept.md`.
4. Perubahan struktur/pola kode wajib disertai update `architecture.md`.
5. Status implementasi diperbarui di `implementation-status.md` setiap menyelesaikan milestone.
6. Jangan menambahkan fitur baru ke kode tanpa mencatatnya di PRD (minimal sebagai P2/roadmap).

## Ringkasan stack

- **Framework:** Next.js 16 (App Router, Server Components, Server Actions)
- **UI:** React 19, Tailwind CSS 4, komponen lokal bergaya shadcn/ui, lucide-react
- **Auth:** Auth.js v5 (`next-auth@beta`), Credentials provider, JWT session 7 hari
- **Database:** PostgreSQL (Neon), Drizzle ORM
- **Validasi:** Zod (satu schema untuk server action dan tipe form)
- **Target deploy:** Vercel Hobby + Neon Free (pilot non-komersial)
