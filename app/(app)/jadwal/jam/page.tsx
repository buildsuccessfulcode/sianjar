import type { Metadata } from "next";
import Link from "next/link";
import {
  CalendarClock,
  CalendarRange,
  Clock,
  Copy,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";

import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { ModalForm } from "@/components/ui/modal-form";
import { NavigationSubmitButton } from "@/components/ui/navigation-submit-button";
import { PageHeader } from "@/components/ui/page-header";
import { SearchField } from "@/components/ui/search-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { getActiveSemester, listSemesters } from "@/data-access/master";
import { listSemesterDays } from "@/data-access/semester-days";
import {
  listSemesterTimeSlotCounts,
  listTimeSlots,
} from "@/data-access/time-slots";
import { DAY_NAMES, TIME_SLOT_KIND_LABELS } from "@/db/schema/enums";
import { requirePagePermission } from "@/lib/dal";
import { buildListHref } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import {
  copyTimeSlotsFromDayAction,
  copyTimeSlotsFromSemesterAction,
  removeTimeSlot,
  saveSemesterDays,
  saveTimeSlot,
  seedDefaultTimeSlots,
} from "./actions";

export const metadata: Metadata = { title: "Jam Pelajaran" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

type SlotRow = Awaited<ReturnType<typeof listTimeSlots>>[number];

const kindVariant = {
  LESSON: "primary",
  BREAK: "warning",
  PRAYER: "info",
} as const;

function shortTime(value: string) {
  return value.slice(0, 5);
}

function TimeSlotFields({
  slot,
  semesterId,
  dayOfWeek,
}: {
  slot?: SlotRow;
  semesterId: string;
  dayOfWeek: number;
}) {
  return (
    <>
      {slot ? <input type="hidden" name="id" value={slot.id} /> : null}
      <input type="hidden" name="semesterId" value={semesterId} />
      <input type="hidden" name="dayOfWeek" value={dayOfWeek} />
      <Field label="Nama" htmlFor="label" name="label" required>
        <Input
          id="label"
          name="label"
          placeholder="Jam 1 / Istirahat / Sholat Dzuhur"
          defaultValue={slot?.label ?? ""}
          required
        />
      </Field>
      <Field label="Jenis" htmlFor="kind" name="kind" required>
        <Select
          id="kind"
          name="kind"
          defaultValue={slot?.kind ?? "LESSON"}
          required
        >
          <option value="LESSON">Jam pelajaran</option>
          <option value="BREAK">Istirahat</option>
          <option value="PRAYER">Sholat / ibadah</option>
        </Select>
      </Field>
      <Field
        label="Nomor jam pelajaran"
        htmlFor="periodNumber"
        name="periodNumber"
        hint="Wajib untuk jam pelajaran. Kosongkan untuk istirahat/sholat."
      >
        <Input
          id="periodNumber"
          name="periodNumber"
          type="number"
          min={1}
          max={20}
          defaultValue={slot?.periodNumber ?? ""}
          placeholder="1"
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Mulai" htmlFor="startTime" name="startTime" required>
          <Input
            id="startTime"
            name="startTime"
            type="time"
            defaultValue={slot ? shortTime(slot.startTime) : ""}
            required
          />
        </Field>
        <Field label="Selesai" htmlFor="endTime" name="endTime" required>
          <Input
            id="endTime"
            name="endTime"
            type="time"
            defaultValue={slot ? shortTime(slot.endTime) : ""}
            required
          />
        </Field>
      </div>
    </>
  );
}

export default async function TimeSlotPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requirePagePermission("manage:jadwal");
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : undefined;
  const kind =
    params.kind === "LESSON" ||
    params.kind === "BREAK" ||
    params.kind === "PRAYER"
      ? params.kind
      : undefined;

  const [semesters, activeSemester, slotCounts] = await Promise.all([
    listSemesters(),
    getActiveSemester(),
    listSemesterTimeSlotCounts(),
  ]);

  const selectedSemester =
    semesters.find((row) => row.id === params.semesterId) ??
    semesters.find((row) => row.id === activeSemester?.id) ??
    semesters[0] ??
    null;

  const allDays = selectedSemester
    ? await listSemesterDays(selectedSemester.id)
    : [];
  const activeDays = allDays.filter((day) => day.isActive);
  const requestedDay = Number(params.day);
  const selectedDay =
    activeDays.find((day) => day.dayOfWeek === requestedDay)?.dayOfWeek ??
    activeDays[0]?.dayOfWeek ??
    1;

  const allSlots = selectedSemester
    ? await listTimeSlots(selectedSemester.id)
    : [];
  const slots = allSlots.filter((slot) => slot.dayOfWeek === selectedDay);
  const daysWithSlots = new Set(allSlots.map((slot) => slot.dayOfWeek));
  const copySources = activeDays.filter(
    (day) => day.dayOfWeek !== selectedDay && daysWithSlots.has(day.dayOfWeek),
  );
  const semesterCopySources = selectedSemester
    ? semesters.filter(
        (semester) =>
          semester.id !== selectedSemester.id &&
          semester.startDate < selectedSemester.startDate &&
          (slotCounts.get(semester.id) ?? 0) > 0,
      )
    : [];

  const filteredSlots = slots.filter((slot) => {
    const matchesKind = kind ? slot.kind === kind : true;
    const matchesQuery = q
      ? slot.label.toLowerCase().includes(q.toLowerCase())
      : true;
    return matchesKind && matchesQuery;
  });
  const lessonCount = slots.filter((slot) => slot.kind === "LESSON").length;
  const breakCount = slots.filter((slot) => slot.kind === "BREAK").length;
  const prayerCount = slots.filter((slot) => slot.kind === "PRAYER").length;

  const backHref = selectedSemester
    ? `/jadwal?semesterId=${selectedSemester.id}`
    : "/jadwal";
  const selfHref = selectedSemester
    ? `/jadwal/jam?semesterId=${selectedSemester.id}&day=${selectedDay}`
    : "/jadwal/jam";
  const returnTo = buildListHref("/jadwal/jam", params);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Jam Pelajaran & Istirahat"
        description="Atur hari aktif dan susunan jam per hari. Setiap hari dapat memiliki jam, istirahat, dan waktu sholat sendiri."
        actions={
          <>
            {selectedSemester && allSlots.length === 0 && semesterCopySources.length > 0 ? (
              <ModalForm
                action={copyTimeSlotsFromSemesterAction}
                returnTo={returnTo}
                triggerLabel="Salin Jam dari Semester Lain"
                triggerIcon={<Copy className="h-4 w-4" />}
                triggerVariant="secondary"
                title="Salin Susunan Jam"
                description="Salin seluruh susunan jam (pelajaran, istirahat, ibadah) dari semester sebelumnya. Semester ini belum memiliki jam."
                submitLabel="Salin Jam"
                pendingText="Menyalin..."
              >
                <input
                  type="hidden"
                  name="targetSemesterId"
                  value={selectedSemester.id}
                />
                <input type="hidden" name="copyTimeSlots" value="true" />
                <Field
                  label="Semester sumber"
                  htmlFor="sourceSemesterId"
                  name="sourceSemesterId"
                  required
                >
                  <Select
                    id="sourceSemesterId"
                    name="sourceSemesterId"
                    defaultValue={semesterCopySources[0]?.id ?? ""}
                    required
                  >
                    {semesterCopySources.map((semester) => (
                      <option key={semester.id} value={semester.id}>
                        {semester.name} — {semester.academicYearName}
                      </option>
                    ))}
                  </Select>
                </Field>
              </ModalForm>
            ) : null}
            {selectedSemester ? (
              <ModalForm
                action={saveTimeSlot}
                returnTo={returnTo}
                triggerLabel="Tambah Jam"
                triggerIcon={<Plus className="h-4 w-4" />}
                title={`Tambah Jam · ${DAY_NAMES[selectedDay - 1]}`}
                description="Pilih jenis istirahat atau sholat untuk waktu non-pelajaran."
                submitLabel="Tambah Jam"
              >
                <TimeSlotFields
                  semesterId={selectedSemester.id}
                  dayOfWeek={selectedDay}
                />
              </ModalForm>
            ) : null}
            <Link
              href={backHref}
              className={buttonVariants({ variant: "secondary" })}
            >
              <CalendarClock className="h-4 w-4" />
              Kembali ke Jadwal
            </Link>
          </>
        }
      />

      {!selectedSemester ? (
        <Alert variant="warning">
          Belum ada semester. Buat semester terlebih dahulu di menu Tahun
          Ajaran.
        </Alert>
      ) : null}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Semester</CardTitle>
          <CardDescription>
            Setiap semester memiliki hari aktif dan susunan jamnya sendiri.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Field label="Semester" htmlFor="filterSemesterId" className="sm:max-w-sm">
              <Select
                id="filterSemesterId"
                name="semesterId"
                defaultValue={selectedSemester?.id ?? ""}
              >
                {semesters.map((semester) => (
                  <option key={semester.id} value={semester.id}>
                    {semester.name} — {semester.academicYearName}
                  </option>
                ))}
              </Select>
            </Field>
            <NavigationSubmitButton pendingText="Memuat...">
              Tampilkan
            </NavigationSubmitButton>
          </form>
        </CardContent>
      </Card>

      {selectedSemester ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarRange className="h-4 w-4" />
              Hari Aktif
            </CardTitle>
            <CardDescription>
              Hari aktif dipakai generator dan kalender. Hari yang sudah memiliki
              jadwal tidak dapat dinonaktifkan.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={saveSemesterDays} className="space-y-3">
              <input
                type="hidden"
                name="semesterId"
                value={selectedSemester.id}
              />
              <div className="grid grid-cols-2 gap-1 sm:grid-cols-4 lg:grid-cols-7">
                {DAY_NAMES.map((day, index) => (
                  <Checkbox
                    key={day}
                    id={`activeDay${index + 1}`}
                    name="days"
                    value={index + 1}
                    label={day}
                    defaultChecked={allDays.some(
                      (row) => row.dayOfWeek === index + 1 && row.isActive,
                    )}
                  />
                ))}
              </div>
              <SubmitButton size="sm" pendingText="Menyimpan...">
                Simpan Hari Aktif
              </SubmitButton>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {selectedSemester && activeDays.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {activeDays.map((day) => (
            <Link
              key={day.dayOfWeek}
              href={`/jadwal/jam?semesterId=${selectedSemester.id}&day=${day.dayOfWeek}`}
              className={cn(
                buttonVariants({
                  variant:
                    day.dayOfWeek === selectedDay ? "primary" : "secondary",
                  size: "sm",
                }),
              )}
            >
              {DAY_NAMES[day.dayOfWeek - 1]}
              {daysWithSlots.has(day.dayOfWeek) ? (
                <Badge variant="neutral" className="ml-1">
                  {allSlots.filter((slot) => slot.dayOfWeek === day.dayOfWeek).length}
                </Badge>
              ) : null}
            </Link>
          ))}
        </div>
      ) : null}

      <FilterBar
        resetHref={selfHref}
        description="Cari nama jam atau saring jenisnya pada hari terpilih."
        formClassName="sm:grid-cols-2 lg:grid-cols-4"
      >
        {selectedSemester ? (
          <>
            <input
              type="hidden"
              name="semesterId"
              value={selectedSemester.id}
            />
            <input type="hidden" name="day" value={selectedDay} />
          </>
        ) : null}
        <SearchField
          defaultValue={q}
          placeholder="Cari nama jam / istirahat..."
        />
        <Field label="Jenis" htmlFor="kind">
          <Select id="kind" name="kind" defaultValue={kind ?? ""}>
            <option value="">Semua jenis</option>
            <option value="LESSON">Jam pelajaran</option>
            <option value="BREAK">Istirahat</option>
            <option value="PRAYER">Sholat / ibadah</option>
          </Select>
        </Field>
      </FilterBar>

      {selectedSemester ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Susunan Jam {DAY_NAMES[selectedDay - 1]} ·{" "}
              {selectedSemester.name} {selectedSemester.academicYearName}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="neutral">{filteredSlots.length} entri</Badge>
              <Badge variant="primary">{lessonCount} pelajaran</Badge>
              <Badge variant="warning">{breakCount} istirahat</Badge>
              <Badge variant="info">{prayerCount} ibadah</Badge>
            </div>
          </div>

          {slots.length === 0 ? (
            <EmptyState
              title={`Belum ada jam untuk hari ${DAY_NAMES[selectedDay - 1]}`}
              description="Gunakan contoh jam atau salin susunan jam dari hari lain yang sudah diatur."
              icon={<Clock className="h-8 w-8" />}
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <form action={seedDefaultTimeSlots}>
                    <input
                      type="hidden"
                      name="semesterId"
                      value={selectedSemester.id}
                    />
                    <input
                      type="hidden"
                      name="dayOfWeek"
                      value={selectedDay}
                    />
                    <input type="hidden" name="returnTo" value={returnTo} />
                    <ConfirmSubmit
                      confirmVariant="primary"
                      confirmLabel="Ya, gunakan"
                      pendingText="Membuat..."
                      title="Gunakan contoh jam"
                      message="Buat susunan contoh berisi jam pelajaran, istirahat, dan sholat dzuhur untuk hari ini?"
                      className={cn(buttonVariants({ variant: "primary" }))}
                    >
                      <Sparkles className="h-4 w-4" />
                      Gunakan Contoh Jam
                    </ConfirmSubmit>
                  </form>
                  {copySources.length > 0 ? (
                    <ModalForm
                      action={copyTimeSlotsFromDayAction}
                      triggerLabel="Salin dari Hari Lain"
                      triggerIcon={<Copy className="h-4 w-4" />}
                      triggerVariant="secondary"
                      title="Salin Susunan Jam"
                      description="Salin seluruh susunan jam dari hari lain pada semester ini."
                      submitLabel="Salin Jam"
                      pendingText="Menyalin..."
                    >
                      <input
                        type="hidden"
                        name="semesterId"
                        value={selectedSemester.id}
                      />
                      <input
                        type="hidden"
                        name="dayOfWeek"
                        value={selectedDay}
                      />
                      <Field
                        label="Hari sumber"
                        htmlFor="sourceDay"
                        name="sourceDay"
                        required
                      >
                        <Select id="sourceDay" name="sourceDay" required>
                          {copySources.map((day) => (
                            <option key={day.dayOfWeek} value={day.dayOfWeek}>
                              {DAY_NAMES[day.dayOfWeek - 1]}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    </ModalForm>
                  ) : null}
                </div>
              }
            />
          ) : filteredSlots.length === 0 ? (
            <EmptyState
              title="Tidak ada jam pada filter ini"
              description="Ubah kata kunci atau jenis jam, lalu terapkan kembali."
              icon={<Clock className="h-8 w-8" />}
            />
          ) : (
            <Card>
              <CardContent className="p-0">
                <ul className="divide-y divide-slate-100">
                  {filteredSlots.map((slot) => (
                    <li
                      key={slot.id}
                      className={cn(
                        "flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between",
                        slot.kind === "BREAK" && "bg-amber-50/40",
                        slot.kind === "PRAYER" && "bg-sky-50/50",
                      )}
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="flex w-24 shrink-0 flex-col rounded-lg bg-white px-2 py-1.5 text-center ring-1 ring-slate-200">
                          <span className="text-sm font-semibold text-slate-800">
                            {shortTime(slot.startTime)}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {shortTime(slot.endTime)}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium text-slate-900">
                              {slot.label}
                            </p>
                            <Badge variant={kindVariant[slot.kind]}>
                              {TIME_SLOT_KIND_LABELS[slot.kind]}
                            </Badge>
                            {slot.periodNumber ? (
                              <span className="text-xs text-slate-500">
                                Jam ke-{slot.periodNumber}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1 self-end sm:self-auto">
                        <ModalForm
                          action={saveTimeSlot}
                          returnTo={returnTo}
                          triggerLabel="Ubah"
                          triggerIcon={<Pencil className="h-3.5 w-3.5" />}
                          triggerVariant="ghost"
                          triggerSize="sm"
                          title="Ubah Jam"
                          description="Perbarui nama, jenis, nomor, atau waktu."
                          submitLabel="Simpan Perubahan"
                        >
                          <TimeSlotFields
                            slot={slot}
                            semesterId={selectedSemester.id}
                            dayOfWeek={selectedDay}
                          />
                        </ModalForm>
                        <form action={removeTimeSlot}>
                          <input
                            type="hidden"
                            name="semesterId"
                            value={selectedSemester.id}
                          />
                          <input
                            type="hidden"
                            name="dayOfWeek"
                            value={selectedDay}
                          />
                          <input type="hidden" name="id" value={slot.id} />
                          <input type="hidden" name="returnTo" value={returnTo} />
                          <ConfirmSubmit
                            variant="ghost"
                            size="sm"
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                            message={`Hapus "${slot.label}" dari susunan jam?`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Hapus
                          </ConfirmSubmit>
                        </form>
                      </div>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>
      ) : null}
    </div>
  );
}
