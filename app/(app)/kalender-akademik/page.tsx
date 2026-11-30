import type { Metadata } from "next";
import { CalendarOff, Pencil, Plus, Trash2 } from "lucide-react";

import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { EmptyState } from "@/components/ui/empty-state";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { ModalForm } from "@/components/ui/modal-form";
import { PageHeader } from "@/components/ui/page-header";
import {
  TABLE_SCROLL_CLASS,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  listCalendarEvents,
  type CalendarEventRow,
} from "@/data-access/calendar";
import { getActiveSemester, listSemesters } from "@/data-access/master";
import {
  CALENDAR_EVENT_KIND_LABELS,
  type CalendarEventKind,
} from "@/db/schema/enums";
import { requirePagePermission } from "@/lib/dal";
import { formatDateId, todayInJakarta } from "@/lib/date";
import { buildListHref } from "@/lib/pagination";
import { removeCalendarEvent, saveCalendarEvent } from "./actions";

export const metadata: Metadata = { title: "Kalender Akademik" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function monthBounds(month: string | undefined) {
  if (!month || !/^\d{4}-\d{2}$/.test(month)) return null;
  const [year, monthIndex] = month.split("-").map(Number);
  const start = new Date(Date.UTC(year, monthIndex - 1, 1));
  const end = new Date(Date.UTC(year, monthIndex, 0));
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

function CalendarEventFields({
  event,
  semesterId,
  defaultDate,
}: {
  event?: CalendarEventRow;
  semesterId: string;
  defaultDate: string;
}) {
  return (
    <>
      {event ? <input type="hidden" name="id" value={event.id} /> : null}
      <input type="hidden" name="semesterId" value={semesterId} />
      <Field label="Nama event" htmlFor="name" name="name" required>
        <Input
          id="name"
          name="name"
          placeholder="Libur semester / Ujian tengah semester"
          defaultValue={event?.name ?? ""}
          required
        />
      </Field>
      <Field label="Jenis" htmlFor="kind" name="kind" required>
        <Select id="kind" name="kind" defaultValue={event?.kind ?? "HOLIDAY"}>
          {(Object.keys(CALENDAR_EVENT_KIND_LABELS) as CalendarEventKind[]).map(
            (kind) => (
              <option key={kind} value={kind}>
                {CALENDAR_EVENT_KIND_LABELS[kind]}
              </option>
            ),
          )}
        </Select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tanggal mulai" htmlFor="startDate" name="startDate" required>
          <Input
            id="startDate"
            name="startDate"
            type="date"
            defaultValue={event?.startDate ?? defaultDate}
            required
          />
        </Field>
        <Field label="Tanggal selesai" htmlFor="endDate" name="endDate" required>
          <Input
            id="endDate"
            name="endDate"
            type="date"
            defaultValue={event?.endDate ?? defaultDate}
            required
          />
        </Field>
      </div>
      <Checkbox
        id="affectsJournal"
        name="affectsJournal"
        value="true"
        label="Mengecualikan monitoring jurnal (libur/ujian)"
        defaultChecked={event?.affectsJournal ?? true}
      />
      <input type="hidden" name="affectsJournal" value="false" />
      <Field label="Catatan" htmlFor="note" name="note">
        <Textarea
          id="note"
          name="note"
          placeholder="Catatan opsional"
          defaultValue={event?.note ?? ""}
        />
      </Field>
    </>
  );
}

export default async function AcademicCalendarPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requirePagePermission("manage:kalender_akademik");
  const params = await searchParams;
  const today = todayInJakarta();
  const month = typeof params.month === "string" ? params.month : undefined;

  const [semesters, activeSemester] = await Promise.all([
    listSemesters(),
    getActiveSemester(),
  ]);
  const selectedSemester =
    semesters.find((row) => row.id === params.semesterId) ??
    semesters.find((row) => row.id === activeSemester?.id) ??
    semesters[0] ??
    null;

  const events = selectedSemester
    ? await listCalendarEvents(selectedSemester.id)
    : [];

  const bounds = monthBounds(month);
  const filteredEvents = bounds
    ? events.filter(
        (event) =>
          event.startDate <= bounds.end && event.endDate >= bounds.start,
      )
    : events;

  const defaultDate =
    selectedSemester &&
    today >= selectedSemester.startDate &&
    today <= selectedSemester.endDate
      ? today
      : (selectedSemester?.startDate ?? today);

  const returnTo = buildListHref("/kalender-akademik", params);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kalender Akademik"
        description="Tandai hari libur, ujian, dan kegiatan akademik. Event yang mengecualikan jurnal tidak dihitung sebagai slot kosong pada monitoring."
        actions={
          selectedSemester ? (
            <ModalForm
              action={saveCalendarEvent}
              returnTo={returnTo}
              triggerLabel="Tambah Event"
              triggerIcon={<Plus className="h-4 w-4" />}
              title="Tambah Event Kalender"
              description="Rentang tanggal harus berada di dalam semester dan tidak overlap dengan event lain."
              submitLabel="Tambah Event"
            >
              <CalendarEventFields
                semesterId={selectedSemester.id}
                defaultDate={defaultDate}
              />
            </ModalForm>
          ) : null
        }
      />

      {!selectedSemester ? (
        <Alert variant="warning">
          Belum ada semester. Buat semester terlebih dahulu di menu Tahun
          Ajaran.
        </Alert>
      ) : (
        <>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Filter</CardTitle>
              <CardDescription>
                Pilih semester dan bulan untuk mempersempit daftar event.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                method="get"
                className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
              >
                <Field label="Semester" htmlFor="semesterId">
                  <Select
                    id="semesterId"
                    name="semesterId"
                    defaultValue={selectedSemester.id}
                  >
                    {semesters.map((semester) => (
                      <option key={semester.id} value={semester.id}>
                        {semester.name} — {semester.academicYearName}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Bulan" htmlFor="month">
                  <Input id="month" name="month" type="month" defaultValue={month} />
                </Field>
                <div className="flex items-end">
                  <button
                    type="submit"
                    className="h-11 rounded-md bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700"
                  >
                    Tampilkan
                  </button>
                </div>
              </form>
            </CardContent>
          </Card>

          {filteredEvents.length === 0 ? (
            <EmptyState
              title="Belum ada event kalender"
              description="Tambahkan hari libur atau kegiatan agar monitoring jurnal menyesuaikan."
              icon={<CalendarOff className="h-8 w-8" />}
            />
          ) : (
            <Table containerClassName={TABLE_SCROLL_CLASS}>
              <TableHeader sticky>
                <TableRow>
                  <TableHead>Event</TableHead>
                  <TableHead>Jenis</TableHead>
                  <TableHead>Rentang</TableHead>
                  <TableHead>Monitoring jurnal</TableHead>
                  <TableHead>Catatan</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredEvents.map((event) => (
                  <TableRow key={event.id}>
                    <TableCell>
                      <p className="font-medium text-slate-900">{event.name}</p>
                    </TableCell>
                    <TableCell>
                      <Badge variant="info">
                        {CALENDAR_EVENT_KIND_LABELS[event.kind]}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      {event.startDate === event.endDate
                        ? formatDateId(event.startDate)
                        : `${formatDateId(event.startDate)} – ${formatDateId(event.endDate)}`}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={event.affectsJournal ? "warning" : "neutral"}
                      >
                        {event.affectsJournal ? "Dikecualikan" : "Tetap dihitung"}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-xs">
                      <p className="truncate text-slate-600">
                        {event.note ?? "—"}
                      </p>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <ModalForm
                          action={saveCalendarEvent}
                          returnTo={returnTo}
                          triggerLabel="Ubah"
                          triggerIcon={<Pencil className="h-3.5 w-3.5" />}
                          triggerVariant="ghost"
                          triggerSize="sm"
                          title="Ubah Event Kalender"
                          description="Perbarui nama, jenis, rentang tanggal, atau pengaruh ke monitoring."
                          submitLabel="Simpan Perubahan"
                        >
                          <CalendarEventFields
                            event={event}
                            semesterId={selectedSemester.id}
                            defaultDate={defaultDate}
                          />
                        </ModalForm>
                        <form action={removeCalendarEvent}>
                          <input type="hidden" name="id" value={event.id} />
                          <input type="hidden" name="returnTo" value={returnTo} />
                          <ConfirmSubmit
                            variant="ghost"
                            size="sm"
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                            message={`Hapus event "${event.name}"?`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Hapus
                          </ConfirmSubmit>
                        </form>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </>
      )}
    </div>
  );
}
