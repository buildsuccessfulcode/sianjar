import type { Metadata } from "next";
import { Pencil, Plus, Tags } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { Field, Input, Select } from "@/components/ui/form";
import { ModalForm } from "@/components/ui/modal-form";
import { PageHeader } from "@/components/ui/page-header";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { listAssessmentCategories } from "@/data-access/grading";
import { ASSESSMENT_MODE_LABELS } from "@/db/schema/enums";
import { requirePagePermission } from "@/lib/dal";
import {
  deleteAssessmentCategoryPermanently,
  saveAssessmentCategory,
  setAssessmentCategoryStatus,
} from "../actions";

export const metadata: Metadata = { title: "Kategori Nilai" };
export const dynamic = "force-dynamic";

type CategoryRow = Awaited<
  ReturnType<typeof listAssessmentCategories>
>[number];

function CategoryFields({ category }: { category?: CategoryRow }) {
  return (
    <>
      {category ? <input type="hidden" name="id" value={category.id} /> : null}
      <Field label="Nama kategori" htmlFor="name" required>
        <Input
          id="name"
          name="name"
          placeholder="Contoh: Ulangan Harian"
          defaultValue={category?.name}
          required
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field
          label="Mode"
          htmlFor="defaultMode"
          hint="Menentukan komponen nilai dan filter kategori saat input asesmen."
          required
        >
          <Select
            id="defaultMode"
            name="defaultMode"
            defaultValue={category?.defaultMode ?? "FORMATIF"}
            required
          >
            <option value="FORMATIF">Formatif</option>
            <option value="SUMATIF">Sumatif</option>
          </Select>
        </Field>
        <Field label="Urutan" htmlFor="sortOrder">
          <Input
            id="sortOrder"
            name="sortOrder"
            type="number"
            min={0}
            max={999}
            defaultValue={category?.sortOrder ?? 0}
          />
        </Field>
        <Field label="Status" htmlFor="isActive">
          <Select
            id="isActive"
            name="isActive"
            defaultValue={category ? (category.isActive ? "true" : "false") : "true"}
          >
            <option value="true">Aktif</option>
            <option value="false">Nonaktif</option>
          </Select>
        </Field>
      </div>
    </>
  );
}

export default async function AssessmentCategoryPage() {
  await requirePagePermission("manage:assessment_categories");
  const categories = await listAssessmentCategories(true);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kategori Asesmen"
        description="Atur nama asesmen yang dipakai sekolah: Tugas, Kuis, Ulangan Harian, ASTS, ASAT, dan lainnya."
        actions={
          <ModalForm
            action={saveAssessmentCategory}
            returnTo="/nilai/kategori"
            triggerLabel="Tambah Kategori"
            triggerIcon={<Plus className="h-4 w-4" />}
            title="Tambah Kategori"
            description="Nama kategori unik per mode. Nama sama boleh dipakai untuk formatif dan sumatif."
            submitLabel="Tambah Kategori"
          >
            <CategoryFields />
          </ModalForm>
        }
      />

      <div className="space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
          <Tags className="h-4 w-4" />
          Daftar Kategori
          <Badge variant="neutral">{categories.length}</Badge>
        </h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead>Mode</TableHead>
              <TableHead>Urutan</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {categories.map((category) => (
              <TableRow key={category.id}>
                <TableCell className="font-medium text-slate-900">
                  {category.name}
                </TableCell>
                <TableCell>
                  <Badge
                    variant={
                      category.defaultMode === "FORMATIF" ? "info" : "primary"
                    }
                  >
                    {ASSESSMENT_MODE_LABELS[category.defaultMode]}
                  </Badge>
                </TableCell>
                <TableCell>{category.sortOrder}</TableCell>
                <TableCell>
                  <Badge variant={category.isActive ? "success" : "neutral"}>
                    {category.isActive ? "Aktif" : "Nonaktif"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-2">
                    <ModalForm
                      action={saveAssessmentCategory}
                      returnTo="/nilai/kategori"
                      triggerLabel="Ubah"
                      triggerIcon={<Pencil className="h-3.5 w-3.5" />}
                      triggerVariant="ghost"
                      triggerSize="sm"
                      title="Ubah Kategori"
                      description="Perbarui nama, mode, atau urutan."
                      submitLabel="Simpan Perubahan"
                    >
                      <CategoryFields category={category} />
                    </ModalForm>
                    <form action={setAssessmentCategoryStatus}>
                      <input type="hidden" name="id" value={category.id} />
                      <input
                        type="hidden"
                        name="returnTo"
                        value="/nilai/kategori"
                      />
                      <input
                        type="hidden"
                        name="isActive"
                        value={category.isActive ? "false" : "true"}
                      />
                      <ConfirmSubmit
                        variant="ghost"
                        size="sm"
                        className={
                          category.isActive
                            ? "text-red-600 hover:bg-red-50 hover:text-red-700"
                            : "text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700"
                        }
                        message={
                          category.isActive
                            ? `Nonaktifkan kategori ${category.name}? Asesmen lama tetap tersimpan dan kategori dapat diaktifkan kembali.`
                            : `Aktifkan kembali kategori ${category.name}?`
                        }
                      >
                        {category.isActive ? "Nonaktifkan" : "Aktifkan"}
                      </ConfirmSubmit>
                    </form>
                    <form action={deleteAssessmentCategoryPermanently}>
                      <input type="hidden" name="id" value={category.id} />
                      <input
                        type="hidden"
                        name="returnTo"
                        value="/nilai/kategori"
                      />
                      <ConfirmSubmit
                        variant="ghost"
                        size="sm"
                        className="text-red-600 hover:bg-red-50 hover:text-red-700"
                        message={`Hapus permanen kategori ${category.name}? Hanya berhasil jika belum dipakai asesmen.`}
                      >
                        Hapus
                      </ConfirmSubmit>
                    </form>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {categories.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-slate-500">
                  Belum ada kategori. Tambahkan kategori asesmen terlebih dahulu.
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
