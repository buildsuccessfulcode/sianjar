# Agent Quick Reference — SiJAR

Dokumen ringkas untuk mempercepat kerja di repo ini. Baca ini dulu; buka dokumen panjang hanya bila perlu.

## Perintah wajib setelah perubahan

```bash
npm run typecheck
npm run lint
npm run build
```

Jika schema berubah: `npm run db:generate` lalu `npm run db:migrate`, dan update `docs/database-concept.md`.

## Source of truth (urutan baca)

1. `docs/prd.md` — apa dan mengapa.
2. `docs/database-concept.md` — model data + invariant.
3. `docs/ui-ux-concept.md` — alur dan komponen.
4. `docs/architecture.md` — struktur kode, auth/RBAC, Server Action, env.
5. `docs/implementation-status.md` — status dan gap.

## Aturan kode singkat

- Auth/RBAC: setiap Server Action wajib `assertPermission()` + cek kepemilikan resource.
- DB hanya lewat `data-access/*`. Jangan query dari page/component.
- Mutasi multi-tabel wajib transaksi `getDbPool()`.
- Form: native `<form>` + Server Action + Zod. Tanpa react-hook-form.
- Tanggal “hari ini” memakai `Asia/Jakarta` (`lib/date.ts`).
- Jangan tambah dependency UI tanpa update `docs/architecture.md`.

## Peta file yang sering disentuh

| Kebutuhan | File |
|---|---|
| Master data + enrollment | `data-access/master.ts` |
| Jadwal + copy jadwal | `data-access/schedules.ts` |
| Editor jadwal interaktif + batch save | `data-access/schedule-editor.ts`, `components/domain/schedule-editor-workspace.tsx` |
| Jurnal + absensi/rekap | `data-access/journals.ts` |
| Kurikulum + pembagian guru | `data-access/curriculum.ts` |
| Generator jadwal (heuristik + CP-SAT) | `data-access/schedule-generation.ts`, `lib/schedule-generator/engine.ts`, `lib/schedule-generator/cp-sat.ts` |
| Nilai + asesmen + skema | `data-access/grading.ts` |
| Validasi form | `lib/validators/*` |
| Permission | `lib/permissions.ts`, `lib/dal.ts` |
| Audit | `lib/audit.ts`, `db/schema/audit.ts` |
| UI primitives | `components/ui/*` |
| Komponen domain | `components/domain/*` |
| Schema | `db/schema/*.ts` |
| Migration | `drizzle/*.sql` |

## Invariant penting

- `students` tidak punya `class_id`; kelas lewat `student_enrollments`.
- Absensi exception-based: hanya ketidakhadiran disimpan.
- Jurnal unik per `(schedule_id, date)`; `journals.teacher_id` adalah snapshot guru.
- Satu tahun ajaran aktif dan satu semester aktif (partial unique index).
- Semester aktif harus berada pada tahun ajaran aktif.
- Jadwal per semester; JP mapel (`class_subjects`) dan pembagian guru (`teaching_assignments`) per tahun ajaran.
- Jurnal, absensi, dan nilai final tidak boleh dihapus permanen.
- `session_patterns` = katalog global opsi ukuran sesi per JP guru pada satu assignment kelas-mapel (mis. 6 JP → `4+2`, `3+3`, `2+2+2`), diurutkan dengan `sort_order`. `teaching_assignments.session_sizes` kini hanya **override manual**; jika NULL, generator memilih salah satu pola global yang feasible untuk `weekly_periods` assignment. Jika JP belum punya pola global, generator fallback fleksibel dengan `maxConsecutive`. Pola strict menempatkan tiap ukuran sebagai blok utuh berurutan yang tidak dipecah dan sesi dari assignment yang sama wajib berada di hari berbeda (satu hari maksimal satu sesi); opsi pola yang tidak cukup hari aktif/jam berurutan dianggap tidak feasible. Pola terpilih dicatat di payload draft (`selectedPatterns`) dan audit `schedule.run.create`.

## Kebijakan Nonaktifkan vs Hapus

- **Nonaktifkan**: mengubah `is_active = false`, tetap tampil di filter Nonaktif, bisa diaktifkan kembali, histori aman.
- **Hapus**: hard delete hanya jika data belum dipakai. Jika ada relasi, server menolak dengan pesan dan menyarankan Nonaktifkan.
- Master dengan histori (tahun ajaran, semester, kelas, mapel, guru, siswa, jurusan) memakai guard relasi.
- Kategori nilai juga memakai pola nonaktif/aktif; hard delete hanya jika belum dipakai asesmen.
- Skema nilai boleh dihapus jika belum dipakai `final_grades`.
- Jurnal/absensi/nilai final tidak punya aksi hapus permanen.

Guard hapus ada di `data-access/master.ts` dan `data-access/grading.ts`. Audit action mengikuti pola `*.delete`, `*.activate`, `*.deactivate`.

## Gotcha yang sering bikin bug

- `schedules` memakai soft delete (`deleted_at`); pastikan query operasional memfilter `deleted_at IS NULL`.
- Generator: heuristik dulu; jika masih ada slot kosong baru memuat CP-SAT (`or-tools-wasm`, dynamic import). Generate ditolak bila solver `INFEASIBLE`/`UNKNOWN`; commit menyisakan coverage check dan rollback jika ada jam kosong. Jangan menghapus `serverExternalPackages`/`outputFileTracingExcludes` untuk `or-tools-wasm` (WASM bisa gagal load atau function membengkak >250 MB).
- Filter semester aktif: `getActiveSemester()` membutuhkan tahun ajaran aktif juga.
- Jurnal harus terikat jadwal; jika belum ada jadwal di semester aktif, jurnal/monitoring kosong.
- Rekap absensi memakai enrollment saat laporan dibuat; siswa pindah kelas bisa membuat angka historis sedikit berbeda.
- `class_subjects`/`teaching_assignments` tidak per semester; guru yang berganti per semester perlu penyesuaian jadwal/assignment.

## Pola Server Action

```ts
"use server";
export async function action(formData: FormData) {
  const user = await assertPermission("permission");
  const parsed = schema.safeParse({ ... });
  if (!parsed.success) return { status: "error", ... };
  try {
    await dataAccess(parsed.data, user);
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }
  revalidatePath("/path");
  redirect("/path");
}
```

## Audit minimal

`schedule.*`, `time_slot.*`, `semester_days.update`, `class_subject.*`, `teaching_assignment.set`, `schedule.run.*`, `calendar_event.*`, `promotion.*`, `academic_year.activate`, `assessment_category.*`, `grading_scheme.*`, `assessment.*`, `grade_entries.save`, `nilai.*`, serta `*.delete`/`*.activate`/`*.deactivate` master.
