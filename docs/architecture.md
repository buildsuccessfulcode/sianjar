# Architecture & Development Guide — SiJAR

Aturan produk/ownership: `docs/prd.md`. Model data: `docs/database-concept.md`. UI: `docs/ui-ux-concept.md`.

## 1. Stack, Versi & Keputusan

| Layer | Teknologi |
|---|---|
| Framework | Next.js `16.4.6` (App Router, Server Components, Server Actions) — `next`, `react`, `react-dom`, `eslint-config-next` di-pin eksak di `package.json` |
| UI runtime | React `19.3.1`; Tailwind CSS `4` (`@tailwindcss/turbopack`); `lucide-react`; `tailwind-merge`; Plus Jakarta Sans + Geist Mono via `next/font/google` |
| Auth | `next-auth@beta` (Auth.js v5), Credentials, JWT 7 hari |
| Database | Neon PostgreSQL + Drizzle ORM (`drizzle-orm`); driver `@neondatabase/serverless` (HTTP reads, Pool transaksi) |
| Validasi | Zod (`zod` 4) |
| Password / Excel / Solver | `bcryptjs` / `exceljs` / `or-tools-wasm` |
| Deploy | Vercel + Neon |

**Keputusan penting:**
- **Cache Components dimatikan.** Dashboard bergantung session/data real-time; `next.config.ts` tidak mengaktifkan `cacheComponents`/`partialPrefetching`; halaman dashboard dynamic rendering.
- **Tidak memakai `middleware`/`proxy` untuk otorisasi.** Proteksi di server component/data access/server action; redirect optimistik oleh `getCurrentUser()` di DAL.
- **Tidak memakai Auth.js adapter.** Sesi JWT; `users` dan `user_roles` dibaca saat authorize/login; menghindari tabel adapter.
- **Server Actions adalah mutation layer.** Tidak ada route API CRUD kecuali export Excel (rekap absensi, nilai akhir, rekap nilai per kelas, jadwal pelajaran, siswa, guru) dan unduh template import (siswa, kurikulum). Upload Server Action `bodySizeLimit: "6mb"` (file dibatasi 5 MB).
- **Form:** native `<form>` + `useActionState`/`useFormStatus`; Zod sumber validasi tunggal.
- **Generator jadwal:** heuristik greedy dulu; bila masih ada slot kosong, `lib/schedule-generator/cp-sat.ts` memanggil CP-SAT (`or-tools-wasm`, dynamic import, server-only) dengan tiap slot kelas sebagai hard constraint `addExactlyOne`. Generate ditolak bila solver `INFEASIBLE`/`UNKNOWN`; commit memvalidasi coverage penuh. `next.config.ts` memakai `serverExternalPackages: ["or-tools-wasm"]` + `outputFileTracingExcludes` agar hanya WASM CP-SAT (~18 MB) yang ikut ke function Vercel; **jangan hapus konfigurasi ini**.
- Versi dependency aktual & riwayat audit: `docs/ARCHIVE.md`.

## 2. Struktur Folder & File Inti

```text
app/
  layout.tsx, globals.css, page.tsx (redirect /dashboard|/login), error/loading
  icon.svg, favicon.ico, apple-icon.png, manifest.ts
  (auth)/login/{page.tsx, login-form.tsx, actions.ts}
  (app)/layout.tsx (AppShell + guard session), actions.ts (logout), error.tsx, loading.tsx
    dashboard/page.tsx
    jurnal/{page.tsx, actions.ts}, jurnal/isi/[scheduleId]/page.tsx, jurnal/[id]/page.tsx
    nilai/{page.tsx, actions.ts, skema/page.tsx, kategori/page.tsx, rekap/page.tsx}
      nilai/[classId]/[subjectId]/{page.tsx, export/route.ts}
      nilai/asesmen/[assessmentId]/page.tsx; nilai/rekap/export/route.ts
    jadwal/{page.tsx, actions.ts, export/route.ts, jam/{page.tsx, actions.ts}, generate/{page.tsx, actions.ts}}
    kurikulum/{page.tsx, actions.ts, template/route.ts}
    kalender-akademik/{page.tsx, actions.ts}
    rekap/absensi/{page.tsx, export/route.ts}
    admin/{tahun-ajaran,jurusan,kelas,mapel,guru,siswa,enrollment}/{page.tsx, actions.ts}
      admin/siswa/{template/route.ts, export/route.ts}; admin/guru/export/route.ts
    guru-mapel/{page.tsx, actions.ts}; promosi/{page.tsx, actions.ts}
    audit/{page.tsx, actions.ts}; akun/password/{page.tsx, actions.ts}
  api/auth/[...nextauth]/route.ts
components/
  ui/          primitives: button, input/form, badge, card, table, table-empty-row, alert, stat-card,
               action-form, confirm-submit, submit-button, navigation-submit-button, toast,
               flash-toast, modal, modal-form, filter-bar, search-field, sortable-head, sort-links,
               pagination, list-query-hidden, hidden-params, help-popover, empty-state, page-header,
               form-state
  domain/      app-shell, logo, schedule-card, teaching-calendar, schedule-editor-workspace,
               schedule-draft-preview, selected-patterns-analysis, attendance-form, assessment-fields,
               monitoring-unfilled-list, grade-recap-table, unlock-grades-form, promotion-commit-form,
               bulk-enrollment-form, enrollment-table, student-table, bulk-class-subjects-form, calendar-scope
db/
  schema/{enums,auth,academic,curriculum,scheduling,grading,audit,index}.ts
  seed.ts, seed-data/*
public/ brand/ (SVG sumber logo), icons/ (PWA 192/512/maskable)
lib/
  auth.ts, dal.ts, permissions.ts, db.ts, date.ts, utils.ts, status.ts, errors.ts, redirect.ts,
  pagination.ts, audit.ts, default-time-slots.ts
  validators/{auth,master,curriculum,schedule,schedule-generation,calendar,grading,audit,common}.ts
  grading/calculate.ts
  schedule-generator/{engine,cp-sat,patterns,types}.ts
  excel/{students,curriculum,master,attendance-recap,final-grades,final-grades-matrix,schedule-timetable}.ts
data-access/
  master.ts, schedules.ts, schedule-editor.ts, time-slots.ts, semester-days.ts, session-patterns.ts,
  curriculum.ts, schedule-generation.ts, calendar.ts, journals.ts, grading.ts, promotions.ts,
  account.ts, audit.ts
scripts/load-env.ts; types/next-auth.d.ts; drizzle/*.sql
```

### Lapisan Aplikasi

```text
Page/Server Component → data-access/* (otorisasi resource + query Drizzle) → lib/db.ts (HTTP/Pool) → Neon
Client form → Server Action ('use server'): 1) auth+permission → 2) Zod → 3) data-access/transaksi → redirect/revalidate/state
```

| Layer | Boleh | Tidak boleh |
|---|---|---|
| `app/**/page.tsx` | fetch via data-access, render, redirect | query DB langsung, mutasi |
| `components` | presentasi, state UI | import `db`, import `data-access` |
| `app/**/actions.ts` | auth, validasi, panggil data-access, redirect | query SQL kompleks |
| `data-access` | query, aturan bisnis, transaksi, cek kepemilikan | `redirect`, membaca cookie implisit untuk UI |
| `lib` | utilitas lintas domain | aturan bisnis spesifik halaman |

**Aturan import:** `data-access/*` tidak boleh diimpor komponen client; `components/ui/*` & `domain/*` presentasional (data via props); Server Action memanggil data-access setelah `assertPermission()`; jangan akses `getDb()` langsung dari komponen/page.

## 3. Auth dan Session

- `lib/auth.ts`: Credentials provider. `authorize()`: 1) validasi Zod `loginSchema`; 2) cari user aktif & belum soft-deleted; 3) `bcrypt.compare`; 4) ambil roles dari `user_roles`; 5) return `{ id, email, name, roles }`.
- `session.strategy = "jwt"`, `maxAge = 7 hari`; callback `jwt` menyalin `id`+`roles` ke token; callback `session` menyalin ke `session.user`; `pages.signIn = "/login"`.
- `types/next-auth.d.ts` menambahkan `roles: Role[]` pada `Session["user"]` dan `JWT`.
- Login action: `loginSchema.safeParse` → `signIn('credentials', {...parsed.data, redirectTo: '/dashboard'})`; tangkap `AuthError` → pesan `Email atau password salah.`; **redirect internal Auth.js yang sukses jangan ditangkap sebagai error biasa**.
- Logout: `signOut({ redirectTo: '/login' })`.
- `lib/dal.ts`:
  - `getCurrentUser = cache(async () => { const session = await auth(); if (!session?.user) redirect('/login'); return session.user })`.
  - `assertPermission(permission)` memanggil `getCurrentUser()`, cek `hasPermission(user.roles, permission)`, throw `ForbiddenError`; return user.
  - `requirePagePermission(permission)` untuk halaman; `assertScopeReadable` untuk scope nilai.
  - `cache()` hanya mendeduplikasi dalam satu render pass; Server Action tetap cek setiap kali.
- `app/(app)/layout.tsx` memanggil `getCurrentUser()` membungkus konten dinamis; halaman tetap wajib `requirePagePermission` untuk akses data spesifik.

## 4. RBAC

- Matrix & aturan ownership kanonik: `docs/prd.md` §2. `lib/permissions.ts` memuat `PERMISSIONS`, `ROLE_PERMISSIONS`, `hasRole`, `hasAnyRole`, `hasPermission`, `isAdmin`, `isWaka`, `isGuru`; `requireRole(user, role)`.
- Permission tambahan: `manage:kurikulum` (ADMIN+WAKA) untuk JP mapel/pembagian guru/pola sesi; `manage:kalender_akademik` (ADMIN+WAKA) untuk event; generator memakai `manage:jadwal`; `delete:audit_log` khusus ADMIN (hapus audit single/filter/purge).
- Penilaian: `read:nilai_own`, `manage:nilai_own`, `read:rapor` semua role (akses dibatasi kepemilikan); `read:nilai_all`, `manage:assessment_categories`, `manage:grading_scheme`, `finalize:nilai` Admin+Waka; Admin kelola semua kelas-mapel; Waka baca semua + finalisasi, input nilai ikut jadwal diajar; unlock hanya Admin.
- Implementasikan aturan ownership di data-access, bukan hanya menyembunyikan tombol.

## 5. Pola Server Action

```ts
"use server";
export async function doSomething(prevState: State, formData: FormData) {
  const user = await assertPermission("manage:jadwal");
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: parsed.error.flatten().fieldErrors };
  try {
    const result = await dataAccessFunction(parsed.data, user);
    await writeAudit(...); // bila aksi kritis, dalam transaksi yang sama
  } catch (error) {
    return { status: "error", message: toUserMessage(error) };
  }
  revalidatePath("/jadwal");
  redirect("/jadwal");
}
```

- Jangan percaya `id`/`teacher_id` dari client untuk kepemilikan; ambil dari session atau baca ulang resource.
- Pesan error aman (jangan bocorkan detail DB); `redirect()` setelah `revalidatePath()`; Server Actions dieksekusi berurutan per client (jangan andalkan `Promise.all` client); transaksi `getDbPool()` + `db.transaction()`.
- Format state:
```ts
export type ActionState = {
  status?: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
};
```

### Import File
- Parsing di `lib/excel/*` dengan direktif `server-only`, bukan di komponen/action.
- Batasi tipe file, ukuran, dan jumlah baris sebelum parsing (siswa: 5 MB/5000 baris; kurikulum: 5 MB/2000 baris).
- Validasi seluruh baris dulu; jika ada baris error, batalkan import sebelum data-access.
- Import siswa: kolom Kelas opsional → enrollment pada tahun ajaran terpilih; insert siswa + insert/reactivate enrollment + audit satu transaksi `getDbPool()`.
- Import kurikulum: cocokkan nama kelas tahun terpilih + kode mapel aktif (tidak membuat mapel baru); duplikat kelas+mapel dijumlahkan; insert/update `class_subjects` + proteksi JP guru + audit satu transaksi.
- Unduh template memakai route handler terpisah + cek permission.

### Nonaktif dan Hapus
Aturan lengkap, guard relasi, dan audit: `docs/database-concept.md` §9. Ringkas: Nonaktifkan = `is_active=false` (bukan `deleted_at`); Hapus = hard delete dengan guard relasi (`ConflictError` + saran Nonaktifkan); jurnal/absensi/nilai final tanpa hard delete; audit dalam transaksi sama.

## 6. Database, Transaksi, Tanggal

- `lib/db.ts`: `getDb()` = Drizzle + `neon-http` lazy init; `getDbPool()` = Drizzle + `neon-serverless` Pool lazy init untuk transaksi; `neonConfig.webSocketConstructor = ws` untuk runtime Node.
- Lazy init penting agar `next build` tidak butuh `DATABASE_URL` saat modul diimpor; **jangan membuat koneksi di top-level module**.
- Semua schema diekspor dari `db/index.ts` agar `drizzle(client, { schema })` dan query relasional tersedia.
- Transaksi: `const db = getDbPool(); await db.transaction(async (tx) => { ... })`.
- Tanggal: kolom `date` = string `YYYY-MM-DD`; “hari ini” dihitung di `Asia/Jakarta` (`lib/date.ts`); `day_of_week` 1=Senin..7=Minggu; format tampilan `Senin, 26 Okt 2026` (`Intl.DateTimeFormat('id-ID')`).
- Performa/kuota Neon: daftar besar wajib pagination server-side; guardrail kapasitas di `docs/ARCHIVE.md`.

## 7. Validasi

- Semua schema Zod di `lib/validators/`; schema sama dipakai tipe `z.infer` dan validasi server action.
- Input `FormData` selalu string → `z.coerce.number()` untuk angka, `z.enum()` untuk status.
- Validasi bisnis (bentrok jadwal, duplikat jurnal, tahun aktif, kepemilikan) di data-access, bukan Zod.

## 8. Error Handling

- `ForbiddenError`/`NotFoundError`/`ConflictError`/`ValidationError` di `lib/errors.ts`.
- Page dapat menangkap error dan menampilkan alert, atau `notFound()`.
- Server action menangkap error domain → `ActionState`; error tak terduga boleh dilempar agar terlihat di log.
- Jangan tampilkan stack trace/pesan SQL ke pengguna; pesan UI berbahasa Indonesia.

## 9. Audit (KANONIK action list)

`lib/audit.ts`: `writeAudit(tx, { actorId, action, entityType, entityId, payload })`. Ditulis dalam transaksi yang sama dengan mutasi.

- **Jadwal/jam:** `schedule.create`, `schedule.update`, `schedule.delete`, `schedule.delete_all`, `schedule.copy`, `time_slot.create`, `time_slot.update`, `time_slot.delete`, `time_slot.seed_default`, `time_slot.copy_day`, `semester_days.update`.
- **Kurikulum:** `class_subject.create`, `class_subject.create_bulk`, `class_subject.update`, `class_subject.delete`, `class_subject.import`, `session_pattern.create`, `session_pattern.update`, `session_pattern.delete`.
- **Generator:** `schedule.run.create`, `schedule.run.commit`, `schedule.run.cancel`, `schedule.run.delete`, `schedule.run.failed`.
- **Kalender/promosi:** `calendar_event.create`, `calendar_event.update`, `calendar_event.delete`, `promotion.commit`, `promotion.cancel`.
- **Akademik/master:** `academic_year.activate`, `academic_year.delete`, `semester.activate`, `semester.delete`, `department.activate`, `department.deactivate`, `department.delete`, `class.activate`, `class.deactivate`, `class.delete`, `subject.activate`, `subject.deactivate`, `subject.delete`, `teacher.delete`, `teacher.reset_password`, `student.delete`, `student.bulk_status`, `student.import`, `enrollment.delete`.
- **Penilaian:** `assessment_category.create`, `assessment_category.update`, `assessment_category.delete`, `assessment_category.activate`, `assessment_category.deactivate`, `grading_scheme.upsert`, `grading_scheme.delete`, `assessment.create`, `assessment.update`, `assessment.delete`, `grade_entries.save`, `nilai.finalize`, `nilai.lock`, `nilai.unlock`.
- **Lainnya:** `journal.create`, `journal.update`, `change_password`, `audit.delete`, `audit.purge`.

## 10. UI System

- `components/ui/*` primitives lokal (tanpa Radix v1); `components/domain/*` komponen domain. Katalog: `docs/ui-ux-concept.md`; spesifikasi visual: `docs/panduan_redesain_ui_ux_sijar.md`.
- Typography: Plus Jakarta Sans via `next/font/google` (`--font-jakarta-sans` di `app/layout.tsx`/`app/globals.css`) + Geist Mono; `tabular-nums` di `TableCell`, `Badge`, `StatCard`, input numerik, jam/JP/nilai.
- Palet semantik status dipusatkan di `components/ui/badge.tsx` (variants `success/warning/danger/info/neutral/primary/violet/blue/purple/pending/done/holiday`) + `lib/status.ts` (HADIR emerald, SAKIT sky, IZIN amber, ALPA rose, DISPENSASI violet). Button `danger` memakai rose-600.
- `AppShell` role-adaptive: semua role memakai bottom nav 5 kolom (`<lg`: 4 tab pintasan + `Menu`) yang membuka drawer full-menu identik dengan menu desktop sesuai role/permission (Esc/backdrop menutup drawer; body scroll terkunci). Desktop (`lg+`): guru murni (`roles` semua `GURU`) memakai sidebar ramping `w-60`; Admin/Waka/multi-role memakai sidebar collapsible `w-60`/`w-20` dengan section heading Operasional/Akademik/Penilaian/Master & Sistem. `AttendanceForm` menerima `hasBottomNav` agar sticky action bar (`bottom-16 lg:bottom-0`) tidak tertutup bottom nav.
- Kepadatan tabel: `Table` `text-sm`, `TableCell` `px-3 py-2 tabular-nums`, `TableHead` `px-3 py-2.5`; kontrol form `min-h-11 text-base sm:text-sm`; `Modal` tetap trap fokus + Esc.
- Logo `LogoMark`/`Logo` dari `components/domain/logo.tsx` (SVG inline, gradien indigo brand); jangan ganti ikon Lucide. Aset merek dari `public/brand/`; PNG/ICO turunan, regenerasi di luar build (mis. `sharp`).
- `cn()` dari `lib/utils.ts`.
- Semua form memakai `Field`/`Input`/`Select` (label, error, `aria-describedby`); tombol submit `SubmitButton` (`useFormStatus`); aksi berisiko memakai `ConfirmSubmit`/`Modal` (unlock nilai memakai `UnlockGradesForm`, commit promosi memakai `CommitPromotionForm`).
- Daftar data: query string (`q`, filter, `sort`, `dir`, `page`, `perPage`) → data-access `list*Paged` → `FilterBar` + `SortableHead`/`SortLinks` + `Pagination`; parser/builder di `lib/pagination.ts`.
- Data-access list wajib `limit`/`offset` dan mengembalikan `{ rows, total, page, perPage, totalPages, from, to }`; jangan ambil seluruh tabel lalu potong di halaman.
- Jangan tambah dependency UI baru tanpa memperbarui dokumen ini.

## 11. Environment Variables

`.env.example`:
```env
DATABASE_URL=postgresql://user:password@host.neon.tech/neondb?sslmode=require
AUTH_SECRET=replace-with-openssl-rand-base64-32
AUTH_TRUST_HOST=true
SEED_ADMIN_EMAIL=admin@sekolah.sch.id
SEED_ADMIN_PASSWORD=Admin123!
```
- `DATABASE_URL` Neon pooled connection string; `AUTH_SECRET` wajib (`openssl rand -base64 32`); `AUTH_TRUST_HOST` untuk dev/self-host; seed opsional email/password admin awal.
- Next.js memuat `.env.local` otomatis; `db:seed` dan `drizzle.config.ts` memuat `.env.local`/`.env` via `scripts/load-env.ts`. **Jangan commit `.env`.**

## 12. Scripts, Verifikasi, Deployment

- Scripts: `dev`, `build`, `start`, `lint` (`eslint`), `typecheck` (`tsc --noEmit`), `db:generate`, `db:migrate`, `db:push`, `db:seed` (`tsx db/seed.ts`), `db:studio`, `docs:check` (`tsx scripts/check-docs.ts`).
- Wajib sebelum selesai: `npm run typecheck`, `npm run lint`, `npm run build`, `npm run docs:check`. Build memakai `DATABASE_URL` dummy bila perlu (dashboard dynamic, tidak query saat build). Jangan tambah unit test framework tanpa kebutuhan; prioritaskan tipe, lint, alur manual.
- `docs:check` = guard sinkronisasi struktural (file wajib, tautan, permission vs PRD, enum/tabel vs database-concept, route vs architecture, audit action vs architecture). Perubahan makna/perilaku tetap wajib update dokumen manual.
- Deploy Vercel: env `DATABASE_URL`, `AUTH_SECRET`, `AUTH_TRUST_HOST=true`; migration sebelum deploy (`npm run db:migrate`); Neon pooled connection, pantau CU-hours; Vercel Hobby non-komersial; region Singapore (`sin1`).
- Generator CP-SAT berjalan di Node runtime (WASM): aktifkan **Fluid compute** (Hobby maks 300 detik, 2 GB/1 vCPU); UI membatasi `timeLimitSeconds` (default 20); function hanya membawa WASM CP-SAT (~18 MB) via `outputFileTracingExcludes`.

## 13. Route & Akses (KANONIK)

| Route | Akses |
|---|---|
| `/login` | publik |
| `/dashboard`, `/akun/password` | semua user login |
| `/jadwal` | semua (guru: jadwal sendiri; Admin/Waka: kelola semua) |
| `/jadwal/jam`, `/jadwal/generate` | Admin, Waka (`manage:jadwal`) |
| `/jadwal/export` | route handler Excel jadwal pelajaran (`.xlsx`, `manage:jadwal`) |
| `/kurikulum`, `/kurikulum/template` | Admin, Waka (`manage:kurikulum`) |
| `/kalender-akademik` | Admin, Waka (`manage:kalender_akademik`) |
| `/jurnal` | semua (guru: milik sendiri) |
| `/jurnal/isi/[scheduleId]` | guru pemilik atau Admin |
| `/jurnal/[id]` | guru pemilik, Admin, Waka |
| `/nilai` | semua (guru: kelas-mapel sendiri; Admin/Waka: semua) |
| `/nilai/[classId]/[subjectId]` | guru pengampu, wali kelas, Admin, Waka |
| `/nilai/[classId]/[subjectId]/export` | route handler Excel nilai akhir (`.xlsx`, hanya `FINAL`/`LOCKED`) |
| `/nilai/asesmen/[assessmentId]` | guru pengampu, Admin (Waka read-only kecuali mengajar) |
| `/nilai/rekap` | Admin/Waka semua kelas & wali kelas kelasnya (`read:rapor` + kepemilikan) |
| `/nilai/rekap/export` | route handler Excel rekap nilai per kelas (`.xlsx`) |
| `/nilai/skema` | Admin, Waka (`manage:grading_scheme`) |
| `/nilai/kategori` | Admin, Waka (`manage:assessment_categories`) |
| `/rekap/absensi` | semua (guru: kelas diajar) |
| `/rekap/absensi/export` | route handler Excel (`.xlsx`) |
| `/guru-mapel` | Admin, Waka |
| `/promosi` | Admin (commit/cancel), Waka (pratinjau) |
| `/audit` | Admin, Waka (read-only); hapus audit hanya Admin (`delete:audit_log`) |
| `/admin/*` | Admin |
| `/admin/siswa/export`, `/admin/guru/export` | route handler Excel sesuai filter (`.xlsx`, `manage:master_data`) |
| `/admin/siswa/template`, `/kurikulum/template` | route handler template import `.xlsx` + cek permission |

## 14. Checklist Menambah Fitur

1. Update `docs/prd.md` (dan dokumen terkait).
2. Tambah/ubah schema Drizzle + migration.
3. Tambah validator Zod.
4. Tambah data-access dengan otorisasi.
5. Tambah server action dengan urutan standar.
6. Tambah UI (Server Component + client hanya untuk interaksi).
7. Tambah audit bila aksi kritis.
8. Update `docs/implementation-status.md` dan dokumen lain yang terdampak (PRD/UI/DB/README).
9. Jalankan typecheck, lint, build, `npm run docs:check`.
