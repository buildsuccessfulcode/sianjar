"use client";

import { useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Field, Input, Select } from "@/components/ui/form";
import { cn } from "@/lib/utils";

export type AssessmentModeValue = "FORMATIF" | "SUMATIF";

export type AssessmentFieldCategory = {
  id: string;
  name: string;
  defaultMode: AssessmentModeValue;
};

export type AssessmentFieldValue = {
  id: string;
  mode: AssessmentModeValue;
  categoryId: string;
  categoryName: string;
  title: string;
  date: string | null;
  maxScore: number;
  weight: number | null;
};

export function AssessmentFields({
  classId,
  subjectId,
  semesterId,
  categories,
  assessment,
}: {
  classId: string;
  subjectId: string;
  semesterId: string;
  categories: AssessmentFieldCategory[];
  assessment?: AssessmentFieldValue;
}) {
  const categoryOptions = [...categories];
  if (
    assessment &&
    !categoryOptions.some((category) => category.id === assessment.categoryId)
  ) {
    categoryOptions.push({
      id: assessment.categoryId,
      name: `${assessment.categoryName} (nonaktif)`,
      defaultMode: assessment.mode,
    });
  }

  const initialMode = assessment?.mode ?? "FORMATIF";
  const [mode, setMode] = useState<AssessmentModeValue>(initialMode);
  const [categoryId, setCategoryId] = useState(
    assessment?.categoryId ??
      categoryOptions.find(
        (category) => category.defaultMode === initialMode,
      )?.id ??
      "",
  );

  const filteredCategories = categoryOptions.filter(
    (category) => category.defaultMode === mode,
  );

  function handleModeChange(nextMode: AssessmentModeValue) {
    setMode(nextMode);
    const nextCategories = categoryOptions.filter(
      (category) => category.defaultMode === nextMode,
    );
    if (!nextCategories.some((category) => category.id === categoryId)) {
      setCategoryId(nextCategories[0]?.id ?? "");
    }
  }

  return (
    <>
      <input type="hidden" name="semesterId" value={semesterId} />
      <input type="hidden" name="classId" value={classId} />
      <input type="hidden" name="subjectId" value={subjectId} />
      {assessment ? <input type="hidden" name="id" value={assessment.id} /> : null}

      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium text-slate-700">
          Mode <span className="ml-0.5 text-rose-600">*</span>
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition",
              mode === "FORMATIF"
                ? "border-blue-300 bg-blue-50 ring-1 ring-blue-200"
                : "border-slate-200 bg-white hover:bg-slate-50",
            )}
          >
            <input
              type="radio"
              name="mode"
              value="FORMATIF"
              checked={mode === "FORMATIF"}
              onChange={() => handleModeChange("FORMATIF")}
              className="mt-0.5 h-4 w-4 accent-blue-600"
              required
            />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-slate-900">
                Formatif
              </span>
              <span className="block text-xs text-slate-500">
                Umpan balik pembelajaran: tugas, kuis, praktik, proyek.
              </span>
            </span>
          </label>
          <label
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition",
              mode === "SUMATIF"
                ? "border-purple-300 bg-purple-50 ring-1 ring-purple-200"
                : "border-slate-200 bg-white hover:bg-slate-50",
            )}
          >
            <input
              type="radio"
              name="mode"
              value="SUMATIF"
              checked={mode === "SUMATIF"}
              onChange={() => handleModeChange("SUMATIF")}
              className="mt-0.5 h-4 w-4 accent-purple-600"
              required
            />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-slate-900">
                Sumatif
              </span>
              <span className="block text-xs text-slate-500">
                Laporan capaian: ulangan harian, ASTS, ASAT.
              </span>
            </span>
          </label>
        </div>
      </fieldset>

      <Field label="Kategori" htmlFor="categoryId" required>
        <Select
          id="categoryId"
          name="categoryId"
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
          disabled={filteredCategories.length === 0}
          required
        >
          {filteredCategories.length === 0 ? (
            <option value="">Belum ada kategori</option>
          ) : null}
          {filteredCategories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </Select>
      </Field>

      {filteredCategories.length === 0 ? (
        <Alert variant="warning" title={`Belum ada kategori ${mode.toLowerCase()}`}>
          Tambahkan kategori mode{" "}
          {mode === "FORMATIF" ? "Formatif" : "Sumatif"} terlebih dahulu di
          halaman Kategori Nilai.
        </Alert>
      ) : null}

      <Field label="Judul asesmen" htmlFor="title" required>
        <Input
          id="title"
          name="title"
          placeholder="Contoh: Ulangan Harian Bab 1"
          defaultValue={assessment?.title}
          required
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Tanggal" htmlFor="date">
          <Input
            id="date"
            name="date"
            type="date"
            defaultValue={assessment?.date ?? ""}
          />
        </Field>
        <Field label="Nilai maksimum" htmlFor="maxScore" required>
          <Input
            id="maxScore"
            name="maxScore"
            type="number"
            min={0.01}
            max={1000}
            step="0.01"
            defaultValue={assessment?.maxScore ?? 100}
            required
          />
        </Field>
        <Field
          label="Bobot internal"
          htmlFor="weight"
          hint="Opsional. Kosong = bobot sama."
        >
          <Input
            id="weight"
            name="weight"
            type="number"
            min={0}
            step="0.01"
            defaultValue={assessment?.weight ?? ""}
          />
        </Field>
      </div>
    </>
  );
}
