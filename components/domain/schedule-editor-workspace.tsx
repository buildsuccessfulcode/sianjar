"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Merge,
  Move,
  Plus,
  Redo2,
  Save,
  Scissors,
  Trash2,
  TriangleAlert,
  Undo2,
} from "lucide-react";

import {
  saveScheduleBatchAction,
  type SaveScheduleBatchResult,
} from "@/app/(app)/jadwal/actions";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

const DAY_NAMES = [
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
  "Minggu",
] as const;

export type ScheduleEditorSlot = {
  id: string;
  label: string;
  kind: "LESSON" | "BREAK" | "PRAYER";
  periodNumber: number | null;
  startTime: string;
  endTime: string;
};

export type ScheduleEditorDay = {
  dayOfWeek: number;
  slots: ScheduleEditorSlot[];
};

export type ScheduleEditorSchedule = {
  id: string;
  classId: string;
  teacherId: string;
  subjectId: string;
  dayOfWeek: number;
  periodStart: number;
  periodEnd: number;
  room: string | null;
};

export type ScheduleEditorClassOption = {
  id: string;
  label: string;
};

export type ScheduleEditorTeacherOption = {
  id: string;
  name: string;
};

export type ScheduleEditorSubjectOption = {
  id: string;
  code: string;
  name: string;
};

export type ScheduleEditorTargetOption = {
  id: string;
  classId: string;
  subjectId: string;
  teacherId: string;
  weeklyPeriods: number;
  patterns: number[][];
  source: "override" | "global" | "flexible";
};

type Props = {
  semester: {
    id: string;
    name: string;
    academicYearName: string;
  };
  classes: ScheduleEditorClassOption[];
  teachers: ScheduleEditorTeacherOption[];
  subjects: ScheduleEditorSubjectOption[];
  teacherSubjectKeys: string[];
  days: ScheduleEditorDay[];
  schedules: ScheduleEditorSchedule[];
  targets: ScheduleEditorTargetOption[];
  classTargetJp: Record<string, number>;
  initialClassId?: string | null;
};

type ScheduleRow = ScheduleEditorSchedule;

type EditFormState = {
  teacherId: string;
  subjectId: string;
  classId: string;
  dayOfWeek: number;
  periodStart: number;
  duration: number;
  room: string;
};

type CreateFormState = EditFormState;

type Issue = {
  id: string;
  level: "danger" | "warning";
  message: string;
  focus?:
    | { type: "class"; id: string }
    | { type: "teacher"; id: string };
};

function duration(row: {
  periodStart: number;
  periodEnd: number;
}) {
  return row.periodEnd - row.periodStart + 1;
}

function overlaps(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
) {
  return aStart <= bEnd && aEnd >= bStart;
}

function formatPattern(sizes: number[]) {
  return sizes.join("+");
}

const BLOCK_COLORS = [
  "border-slate-200 border-l-indigo-300 bg-indigo-50/70 text-slate-800",
  "border-slate-200 border-l-emerald-300 bg-emerald-50/70 text-slate-800",
  "border-slate-200 border-l-amber-300 bg-amber-50/70 text-slate-800",
  "border-slate-200 border-l-sky-300 bg-sky-50/70 text-slate-800",
  "border-slate-200 border-l-rose-300 bg-rose-50/70 text-slate-800",
  "border-slate-200 border-l-violet-300 bg-violet-50/70 text-slate-800",
];

function colorForSubject(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) % BLOCK_COLORS.length;
  }
  return BLOCK_COLORS[hash];
}

function newTempId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `new-${crypto.randomUUID()}`;
  }
  return `new-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function sameSchedule(a: ScheduleRow, b: ScheduleRow) {
  return (
    a.teacherId === b.teacherId &&
    a.subjectId === b.subjectId &&
    a.classId === b.classId &&
    a.dayOfWeek === b.dayOfWeek &&
    a.periodStart === b.periodStart &&
    a.periodEnd === b.periodEnd &&
    (a.room ?? "") === (b.room ?? "")
  );
}

function Metric({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">
        {value}
      </p>
      {hint ? <p className="text-[11px] text-slate-500">{hint}</p> : null}
    </div>
  );
}

export function ScheduleEditorWorkspace({
  semester,
  classes,
  teachers,
  subjects,
  teacherSubjectKeys,
  days,
  schedules,
  targets,
  classTargetJp,
  initialClassId,
}: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [items, setItems] = useState<ScheduleRow[]>(() => schedules.map((row) => ({ ...row })));
  const [baselineRows, setBaselineRows] = useState<ScheduleRow[]>(() =>
    schedules.map((row) => ({ ...row })),
  );
  const [history, setHistory] = useState<ScheduleRow[][]>([]);
  const [future, setFuture] = useState<ScheduleRow[][]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [panelMode, setPanelMode] = useState<"edit" | "create" | null>(null);
  const [mode, setMode] = useState<"idle" | "move" | "swap">("idle");
  const [actionError, setActionError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<"detail" | "issues">(
    "detail",
  );
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);

  const [viewMode, setViewMode] = useState<"class" | "teacher">("class");
  const [selectedClassId, setSelectedClassId] = useState<string>(
    initialClassId && classes.some((row) => row.id === initialClassId)
      ? initialClassId
      : (classes[0]?.id ?? ""),
  );
  const initialTeacherId =
    schedules[0]?.teacherId && teachers.some((row) => row.id === schedules[0].teacherId)
      ? schedules[0].teacherId
      : (teachers[0]?.id ?? "");
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(initialTeacherId);

  const [editForm, setEditForm] = useState<EditFormState>({
    teacherId: "",
    subjectId: "",
    classId: "",
    dayOfWeek: 1,
    periodStart: 1,
    duration: 1,
    room: "",
  });
  const [editError, setEditError] = useState<string | null>(null);
  const [splitAfter, setSplitAfter] = useState(1);

  const [createForm, setCreateForm] = useState<CreateFormState>({
    teacherId: "",
    subjectId: "",
    classId: "",
    dayOfWeek: 1,
    periodStart: 1,
    duration: 1,
    room: "",
  });
  const [createError, setCreateError] = useState<string | null>(null);

  const [draggingId, setDraggingId] = useState<string | null>(null);

  const teacherSubjectSet = useMemo(
    () => new Set(teacherSubjectKeys),
    [teacherSubjectKeys],
  );
  const classById = useMemo(
    () => new Map(classes.map((row) => [row.id, row])),
    [classes],
  );
  const teacherById = useMemo(
    () => new Map(teachers.map((row) => [row.id, row])),
    [teachers],
  );
  const subjectById = useMemo(
    () => new Map(subjects.map((row) => [row.id, row])),
    [subjects],
  );

  const dayInfo = useMemo(
    () =>
      days
        .map((day) => {
          const lessonPeriods = day.slots
            .filter(
              (slot) => slot.kind === "LESSON" && slot.periodNumber !== null,
            )
            .map((slot) => slot.periodNumber as number)
            .sort((a, b) => a - b);
          return {
            ...day,
            lessonPeriods,
            lessonSet: new Set(lessonPeriods),
          };
        })
        .filter((day) => day.lessonPeriods.length > 0),
    [days],
  );
  const lessonSetByDay = useMemo(
    () => new Map(dayInfo.map((day) => [day.dayOfWeek, day.lessonSet])),
    [dayInfo],
  );
  const periodNumbers = useMemo(
    () =>
      [...new Set(dayInfo.flatMap((day) => day.lessonPeriods))].sort(
        (a, b) => a - b,
      ),
    [dayInfo],
  );
  const periodTimeByNumber = useMemo(() => {
    const map = new Map<number, string>();
    for (const day of dayInfo) {
      for (const slot of day.slots) {
        if (
          slot.kind === "LESSON" &&
          slot.periodNumber !== null &&
          !map.has(slot.periodNumber)
        ) {
          map.set(
            slot.periodNumber,
            `${slot.startTime.slice(0, 5)}–${slot.endTime.slice(0, 5)}`,
          );
        }
      }
    }
    return map;
  }, [dayInfo]);
  const capacityPerClass = useMemo(
    () =>
      dayInfo.reduce(
        (total, day) => total + day.lessonPeriods.length,
        0,
      ),
    [dayInfo],
  );

  const visibleRows = useMemo(
    () =>
      items.filter((row) =>
        viewMode === "class"
          ? row.classId === selectedClassId
          : row.teacherId === selectedTeacherId,
      ),
    [items, selectedClassId, selectedTeacherId, viewMode],
  );
  const visibleBlockBySlot = useMemo(() => {
    const map = new Map<string, ScheduleRow>();
    for (const row of visibleRows) {
      for (let period = row.periodStart; period <= row.periodEnd; period += 1) {
        map.set(`${row.dayOfWeek}:${period}`, row);
      }
    }
    return map;
  }, [visibleRows]);

  const selectedRow = useMemo(
    () => items.find((row) => row.id === selectedId) ?? null,
    [items, selectedId],
  );

  const baselineById = useMemo(
    () => new Map(baselineRows.map((row) => [row.id, row])),
    [baselineRows],
  );

  const operations = useMemo(() => {
    const create: {
      tempId: string;
      teacherId: string;
      subjectId: string;
      classId: string;
      dayOfWeek: number;
      periodStart: number;
      periodEnd: number;
      room?: string;
    }[] = [];
    const update: {
      id: string;
      teacherId: string;
      subjectId: string;
      classId: string;
      dayOfWeek: number;
      periodStart: number;
      periodEnd: number;
      room?: string;
    }[] = [];
    const remove: { id: string }[] = [];
    const currentIds = new Set(items.map((row) => row.id));
    for (const row of baselineRows) {
      if (!currentIds.has(row.id)) remove.push({ id: row.id });
    }
    for (const row of items) {
      const fields = {
        teacherId: row.teacherId,
        subjectId: row.subjectId,
        classId: row.classId,
        dayOfWeek: row.dayOfWeek,
        periodStart: row.periodStart,
        periodEnd: row.periodEnd,
        room: row.room ?? undefined,
      };
      if (row.id.startsWith("new-")) {
        create.push({ ...fields, tempId: row.id });
      } else {
        const base = baselineById.get(row.id);
        if (!base || !sameSchedule(base, row)) {
          update.push({ ...fields, id: row.id });
        }
      }
    }
    return { create, update, delete: remove };
  }, [baselineById, baselineRows, items]);

  const dirtyCount =
    operations.create.length + operations.update.length + operations.delete.length;

  useEffect(() => {
    if (dirtyCount === 0) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirtyCount]);

  function selectRow(row: ScheduleRow | null) {
    if (!row) {
      setSelectedId(null);
      setPanelMode(null);
      setEditError(null);
      return;
    }
    setSelectedId(row.id);
    setPanelMode("edit");
    setEditForm({
      teacherId: row.teacherId,
      subjectId: row.subjectId,
      classId: row.classId,
      dayOfWeek: row.dayOfWeek,
      periodStart: row.periodStart,
      duration: duration(row),
      room: row.room ?? "",
    });
    setEditError(null);
    setSplitAfter(Math.max(1, Math.floor(duration(row) / 2)));
  }

  function commitItems(next: ScheduleRow[]) {
    setHistory((prev) => [...prev.slice(-49), items]);
    setFuture([]);
    setItems(next);
  }

  function undo() {
    if (history.length === 0) return;
    const previous = history[history.length - 1];
    setHistory(history.slice(0, -1));
    setFuture([items, ...future.slice(0, 49)]);
    setItems(previous);
    selectRow(null);
    setMode("idle");
    setActionError(null);
  }

  function redo() {
    if (future.length === 0) return;
    const next = future[0];
    setFuture(future.slice(1));
    setHistory([...history.slice(-49), items]);
    setItems(next);
    selectRow(null);
    setMode("idle");
    setActionError(null);
  }

  function discardChanges() {
    setItems(baselineRows.map((row) => ({ ...row })));
    setHistory([]);
    setFuture([]);
    selectRow(null);
    setMode("idle");
    setActionError(null);
    setSaveError(null);
  }

  function placementError(
    candidate: {
      teacherId: string;
      subjectId: string;
      classId: string;
      dayOfWeek: number;
      periodStart: number;
      periodEnd: number;
    },
    ignoreIds: Set<string>,
  ) {
    if (candidate.periodStart > candidate.periodEnd) {
      return "Jam selesai harus setelah jam mulai.";
    }
    const teacherName = teacherById.get(candidate.teacherId)?.name ?? "Guru";
    const subjectName = subjectById.get(candidate.subjectId)?.name ?? "Mapel";
    const className = classById.get(candidate.classId)?.label ?? "Kelas";
    if (!teacherById.has(candidate.teacherId)) return "Guru tidak ditemukan.";
    if (!subjectById.has(candidate.subjectId)) return "Mapel tidak ditemukan.";
    if (!classById.has(candidate.classId)) return "Kelas tidak ditemukan.";
    if (!teacherSubjectSet.has(`${candidate.teacherId}:${candidate.subjectId}`)) {
      return `Guru ${teacherName} belum dipetakan ke mapel ${subjectName}.`;
    }
    const dayLabel = DAY_NAMES[candidate.dayOfWeek - 1];
    const available = lessonSetByDay.get(candidate.dayOfWeek);
    if (!available || available.size === 0) {
      return `Hari ${dayLabel} tidak memiliki jam pelajaran.`;
    }
    for (
      let period = candidate.periodStart;
      period <= candidate.periodEnd;
      period += 1
    ) {
      if (!available.has(period)) {
        return `Jam ${period} tidak tersedia pada hari ${dayLabel}.`;
      }
    }
    for (const row of items) {
      if (ignoreIds.has(row.id)) continue;
      if (row.dayOfWeek !== candidate.dayOfWeek) continue;
      if (
        !overlaps(
          row.periodStart,
          row.periodEnd,
          candidate.periodStart,
          candidate.periodEnd,
        )
      ) {
        continue;
      }
      if (row.teacherId === candidate.teacherId) {
        return `Guru ${teacherName} bentrok dengan ${subjectById.get(row.subjectId)?.name ?? "mapel lain"} di ${dayLabel} jam ${row.periodStart}–${row.periodEnd}.`;
      }
      if (row.classId === candidate.classId) {
        return `Kelas ${className} bentrok dengan ${subjectById.get(row.subjectId)?.name ?? "mapel lain"} di ${dayLabel} jam ${row.periodStart}–${row.periodEnd}.`;
      }
    }
    return null;
  }

  function focusClass(id: string) {
    setViewMode("class");
    setSelectedClassId(id);
    setSelectedId(null);
    setPanelMode(null);
    setMode("idle");
  }

  function focusTeacher(id: string) {
    setViewMode("teacher");
    setSelectedTeacherId(id);
    setSelectedId(null);
    setPanelMode(null);
    setMode("idle");
  }

  function openCreateForm(dayOfWeek: number, periodStart: number) {
    const defaultSubject = subjects[0]?.id ?? "";
    const defaultClass =
      viewMode === "class" ? selectedClassId : (classes[0]?.id ?? "");
    const defaultTeacher =
      viewMode === "teacher"
        ? selectedTeacherId
        : (teachers.find((teacher) =>
            teacherSubjectSet.has(`${teacher.id}:${defaultSubject}`),
          )?.id ?? "");
    setCreateForm({
      teacherId: defaultTeacher,
      subjectId: defaultSubject,
      classId: defaultClass,
      dayOfWeek,
      periodStart,
      duration: 1,
      room: "",
    });
    setCreateError(null);
    setSelectedId(null);
    setPanelMode("create");
    setMode("idle");
    setActionError(null);
  }

  function handleEmptyClick(dayOfWeek: number, periodStart: number) {
    if (mode === "move" && selectedRow) {
      attemptMove(selectedRow.id, dayOfWeek, periodStart);
      return;
    }
    if (mode === "swap") {
      setActionError("Pilih blok jadwal lain untuk ditukar, bukan slot kosong.");
      return;
    }
    openCreateForm(dayOfWeek, periodStart);
  }

  function attemptMove(id: string, dayOfWeek: number, periodStart: number) {
    const row = items.find((item) => item.id === id);
    if (!row) return;
    const durationValue = duration(row);
    const candidate = {
      ...row,
      dayOfWeek,
      periodStart,
      periodEnd: periodStart + durationValue - 1,
    };
    const error = placementError(candidate, new Set([id]));
    if (error) {
      setActionError(error);
      return;
    }
    commitItems(items.map((item) => (item.id === id ? candidate : item)));
    selectRow(candidate);
    setMode("idle");
    setActionError(null);
  }

  function attemptSwap(idA: string, idB: string) {
    if (idA === idB) {
      setMode("idle");
      return;
    }
    const rowA = items.find((row) => row.id === idA);
    const rowB = items.find((row) => row.id === idB);
    if (!rowA || !rowB) return;
    if (duration(rowA) !== duration(rowB)) {
      setActionError(
        "Tukar langsung hanya untuk blok dengan durasi JP yang sama. Gunakan Pindah atau Ubah JP.",
      );
      return;
    }
    const nextA = {
      ...rowA,
      dayOfWeek: rowB.dayOfWeek,
      periodStart: rowB.periodStart,
      periodEnd: rowB.periodEnd,
    };
    const nextB = {
      ...rowB,
      dayOfWeek: rowA.dayOfWeek,
      periodStart: rowA.periodStart,
      periodEnd: rowA.periodEnd,
    };
    const ignore = new Set([idA, idB]);
    const errorA = placementError(nextA, ignore);
    const errorB = placementError(nextB, ignore);
    const error = errorA ?? errorB;
    if (error) {
      setActionError(error);
      return;
    }
    commitItems(
      items.map((row) => {
        if (row.id === idA) return nextA;
        if (row.id === idB) return nextB;
        return row;
      }),
    );
    selectRow(nextA);
    setMode("idle");
    setActionError(null);
  }

  function handleBlockClick(row: ScheduleRow) {
    if (mode === "swap" && selectedRow) {
      attemptSwap(selectedRow.id, row.id);
      return;
    }
    if (mode === "move" && selectedRow && selectedRow.id !== row.id) {
      setActionError(
        "Mode pindah hanya ke slot kosong. Gunakan Tukar untuk menukar dengan blok lain.",
      );
      return;
    }
    selectRow(row);
    setMode("idle");
    setActionError(null);
  }

  function handleEditSubmit() {
    if (!selectedRow) return;
    const candidate = {
      ...selectedRow,
      teacherId: editForm.teacherId,
      subjectId: editForm.subjectId,
      classId: editForm.classId,
      dayOfWeek: editForm.dayOfWeek,
      periodStart: editForm.periodStart,
      periodEnd: editForm.periodStart + editForm.duration - 1,
      room: editForm.room.trim() ? editForm.room.trim() : null,
    };
    const error = placementError(candidate, new Set([selectedRow.id]));
    if (error) {
      setEditError(error);
      return;
    }
    commitItems(
      items.map((row) => (row.id === selectedRow.id ? candidate : row)),
    );
    selectRow(candidate);
    setActionError(null);
  }

  function handleCreateSubmit() {
    const candidate: ScheduleRow = {
      id: newTempId(),
      teacherId: createForm.teacherId,
      subjectId: createForm.subjectId,
      classId: createForm.classId,
      dayOfWeek: createForm.dayOfWeek,
      periodStart: createForm.periodStart,
      periodEnd: createForm.periodStart + createForm.duration - 1,
      room: createForm.room.trim() ? createForm.room.trim() : null,
    };
    const error = placementError(candidate, new Set());
    if (error) {
      setCreateError(error);
      return;
    }
    commitItems([...items, candidate]);
    selectRow(candidate);
    setCreateError(null);
    setActionError(null);
  }

  function handleDeleteSelected() {
    if (!selectedRow) return;
    commitItems(items.filter((row) => row.id !== selectedRow.id));
    setSelectedId(null);
    setPanelMode(null);
    setMode("idle");
    setActionError(null);
  }

  function handleSplit() {
    if (!selectedRow) return;
    const total = duration(selectedRow);
    if (splitAfter < 1 || splitAfter >= total) return;
    const first = {
      ...selectedRow,
      periodEnd: selectedRow.periodStart + splitAfter - 1,
    };
    const second: ScheduleRow = {
      ...selectedRow,
      id: newTempId(),
      periodStart: selectedRow.periodStart + splitAfter,
      periodEnd: selectedRow.periodEnd,
    };
    const ignore = new Set([selectedRow.id]);
    const error =
      placementError(first, ignore) ?? placementError(second, ignore);
    if (error) {
      setActionError(error);
      return;
    }
    const next: ScheduleRow[] = [];
    for (const row of items) {
      if (row.id === selectedRow.id) {
        next.push(first, second);
      } else {
        next.push(row);
      }
    }
    commitItems(next);
    selectRow(first);
    setActionError(null);
  }

  const adjacentRow = useMemo(() => {
    if (!selectedRow) return null;
    return (
      items.find(
        (row) =>
          row.id !== selectedRow.id &&
          row.classId === selectedRow.classId &&
          row.teacherId === selectedRow.teacherId &&
          row.subjectId === selectedRow.subjectId &&
          row.dayOfWeek === selectedRow.dayOfWeek &&
          (row.periodEnd + 1 === selectedRow.periodStart ||
            selectedRow.periodEnd + 1 === row.periodStart),
      ) ?? null
    );
  }, [items, selectedRow]);

  function handleMerge() {
    if (!selectedRow || !adjacentRow) return;
    const keepSelected =
      !selectedRow.id.startsWith("new-") ||
      adjacentRow.id.startsWith("new-");
    const keep = keepSelected ? selectedRow : adjacentRow;
    const merged: ScheduleRow = {
      ...keep,
      periodStart: Math.min(selectedRow.periodStart, adjacentRow.periodStart),
      periodEnd: Math.max(selectedRow.periodEnd, adjacentRow.periodEnd),
      room: selectedRow.room ?? adjacentRow.room,
    };
    const ignore = new Set([selectedRow.id, adjacentRow.id]);
    const error = placementError(merged, ignore);
    if (error) {
      setActionError(error);
      return;
    }
    commitItems([
      ...items.filter((row) => row.id !== selectedRow.id && row.id !== adjacentRow.id),
      merged,
    ]);
    selectRow(merged);
    setActionError(null);
  }

  function handleSave() {
    if (dirtyCount === 0 || isPending) return;
    setSaveError(null);
    startTransition(async () => {
      const payload = {
        semesterId: semester.id,
        operations,
      };
      const result: SaveScheduleBatchResult =
        await saveScheduleBatchAction(payload);
      if (result.status === "error") {
        setSaveError(result.message);
        toast({
          title: "Gagal menyimpan",
          description: result.message,
          variant: "error",
        });
        return;
      }
      const renamed = items.map((row) =>
        result.idMap[row.id] ? { ...row, id: result.idMap[row.id] } : row,
      );
      setItems(renamed);
      setBaselineRows(renamed.map((row) => ({ ...row })));
      setHistory([]);
      setFuture([]);
      setSelectedId((current) =>
        current && result.idMap[current] ? result.idMap[current] : current,
      );
      toast({
        title: "Berhasil",
        description: result.message,
        variant: "success",
      });
      router.refresh();
    });
  }

  const classStats = useMemo(() => {
    const occupiedByClass = new Map<string, Map<string, Set<number>>>();
    for (const row of items) {
      let byDay = occupiedByClass.get(row.classId);
      if (!byDay) {
        byDay = new Map();
        occupiedByClass.set(row.classId, byDay);
      }
      let set = byDay.get(`${row.dayOfWeek}`);
      if (!set) {
        set = new Set();
        byDay.set(`${row.dayOfWeek}`, set);
      }
      for (let period = row.periodStart; period <= row.periodEnd; period += 1) {
        set.add(period);
      }
    }
    return classes.map((kelas) => {
      const rows = items.filter((row) => row.classId === kelas.id);
      const scheduled = rows.reduce((total, row) => total + duration(row), 0);
      const target = classTargetJp[kelas.id] ?? capacityPerClass;
      const byDay = occupiedByClass.get(kelas.id);
      let gaps = 0;
      for (const day of dayInfo) {
        const set = byDay?.get(`${day.dayOfWeek}`);
        for (const period of day.lessonPeriods) {
          if (!set?.has(period)) gaps += 1;
        }
      }
      const coverage =
        target > 0 ? Math.min(100, Math.round((scheduled / target) * 100)) : 100;
      return {
        ...kelas,
        scheduled,
        target,
        gaps,
        coverage,
        issueCount: (gaps > 0 ? 1 : 0) + (scheduled !== target ? 1 : 0),
      };
    });
  }, [capacityPerClass, classTargetJp, classes, dayInfo, items]);

  const teacherStats = useMemo(
    () =>
      teachers.map((teacher) => {
        const total = items
          .filter((row) => row.teacherId === teacher.id)
          .reduce((sum, row) => sum + duration(row), 0);
        return {
          ...teacher,
          total,
          overloaded: total > capacityPerClass,
        };
      }),
    [capacityPerClass, items, teachers],
  );

  const scheduledPeriods = useMemo(
    () => items.reduce((total, row) => total + duration(row), 0),
    [items],
  );
  const totalCapacity = classes.length * capacityPerClass;
  const coveragePct =
    totalCapacity > 0
      ? Math.min(100, Math.round((scheduledPeriods / totalCapacity) * 100))
      : 100;
  const totalGaps = classStats.reduce((total, row) => total + row.gaps, 0);
  const overloadedTeachers = teacherStats.filter((row) => row.overloaded);

  const issues = useMemo<Issue[]>(() => {
    const result: Issue[] = [];
    const teacherSeen = new Map<string, ScheduleRow>();
    const classSeen = new Map<string, ScheduleRow>();
    for (const row of items) {
      for (let period = row.periodStart; period <= row.periodEnd; period += 1) {
        const teacherKey = `${row.teacherId}:${row.dayOfWeek}:${period}`;
        const teacherConflict = teacherSeen.get(teacherKey);
        if (teacherConflict) {
          result.push({
            id: `conflict-teacher-${row.id}-${period}`,
            level: "danger",
            message: `Guru ${teacherById.get(row.teacherId)?.name ?? ""} bentrok di ${DAY_NAMES[row.dayOfWeek - 1]} jam ${period}.`,
            focus: { type: "teacher", id: row.teacherId },
          });
        } else {
          teacherSeen.set(teacherKey, row);
        }
        const classKey = `${row.classId}:${row.dayOfWeek}:${period}`;
        const classConflict = classSeen.get(classKey);
        if (classConflict) {
          result.push({
            id: `conflict-class-${row.id}-${period}`,
            level: "danger",
            message: `Kelas ${classById.get(row.classId)?.label ?? ""} bentrok di ${DAY_NAMES[row.dayOfWeek - 1]} jam ${period}.`,
            focus: { type: "class", id: row.classId },
          });
        } else {
          classSeen.set(classKey, row);
        }
      }
    }

    for (const row of classStats) {
      if (row.gaps > 0) {
        result.push({
          id: `gap-${row.id}`,
          level: "warning",
          message: `${row.label}: ${row.gaps} slot kosong (${row.scheduled}/${row.target} JP).`,
          focus: { type: "class", id: row.id },
        });
      } else if (row.scheduled !== row.target) {
        result.push({
          id: `target-${row.id}`,
          level: "warning",
          message: `${row.label}: JP terjadwal ${row.scheduled}, target ${row.target}.`,
          focus: { type: "class", id: row.id },
        });
      }
    }
    for (const teacher of overloadedTeachers) {
      result.push({
        id: `teacher-${teacher.id}`,
        level: "danger",
        message: `Guru ${teacher.name}: ${teacher.total} JP melebihi kapasitas minggu ${capacityPerClass} JP.`,
        focus: { type: "teacher", id: teacher.id },
      });
    }

    const actualByTarget = new Map<string, number[]>();
    for (const row of items) {
      const key = `${row.classId}:${row.subjectId}:${row.teacherId}`;
      const list = actualByTarget.get(key) ?? [];
      list.push(duration(row));
      actualByTarget.set(key, list);
    }
    const targetKeys = new Set<string>();
    for (const target of targets) {
      const key = `${target.classId}:${target.subjectId}:${target.teacherId}`;
      targetKeys.add(key);
      const actualSizes = actualByTarget.get(key) ?? [];
      const actualTotal = actualSizes.reduce((sum, size) => sum + size, 0);
      const className = classById.get(target.classId)?.label ?? "Kelas";
      const subjectName = subjectById.get(target.subjectId)?.name ?? "Mapel";
      const teacherName = teacherById.get(target.teacherId)?.name ?? "Guru";
      if (actualTotal !== target.weeklyPeriods) {
        result.push({
          id: `jp-${target.id}`,
          level: "warning",
          message: `${className} · ${subjectName} (${teacherName}): JP ${actualTotal}/${target.weeklyPeriods}.`,
          focus: { type: "class", id: target.classId },
        });
      } else if (target.patterns.length > 0 && actualSizes.length > 0) {
        const normalizedActual = [...actualSizes].sort((a, b) => b - a).join("+");
        const allowed = new Set(
          target.patterns.map((sizes) =>
            [...sizes].sort((a, b) => b - a).join("+"),
          ),
        );
        if (!allowed.has(normalizedActual)) {
          result.push({
            id: `pattern-${target.id}`,
            level: "warning",
            message: `${className} · ${subjectName} (${teacherName}): pola aktual ${formatPattern([...actualSizes].sort((a, b) => b - a))}, target ${target.patterns.map((sizes) => formatPattern([...sizes].sort((a, b) => b - a))).join(" / ")}.`,
            focus: { type: "class", id: target.classId },
          });
        }
      }
    }
    for (const [key, sizes] of actualByTarget) {
      if (targetKeys.has(key)) continue;
      const [classId, subjectId, teacherId] = key.split(":");
      result.push({
        id: `extra-${key}`,
        level: "warning",
        message: `Jadwal di luar kurikulum: ${classById.get(classId)?.label ?? ""} · ${subjectById.get(subjectId)?.name ?? ""} (${teacherById.get(teacherId)?.name ?? ""}) ${formatPattern(sizes)}.`,
        focus: { type: "class", id: classId },
      });
    }
    return result;
  }, [
    capacityPerClass,
    classById,
    classStats,
    items,
    overloadedTeachers,
    subjectById,
    targets,
    teacherById,
  ]);

  const sortedIssues = useMemo(
    () =>
      [...issues].sort((a, b) =>
        a.level === b.level ? 0 : a.level === "danger" ? -1 : 1,
      ),
    [issues],
  );

  const selectedTarget = useMemo(() => {
    if (!selectedRow) return null;
    return (
      targets.find(
        (target) =>
          target.classId === selectedRow.classId &&
          target.subjectId === selectedRow.subjectId &&
          target.teacherId === selectedRow.teacherId,
      ) ?? null
    );
  }, [selectedRow, targets]);

  const editTeachers = useMemo(
    () =>
      teachers.filter((teacher) =>
        teacherSubjectSet.has(`${teacher.id}:${editForm.subjectId}`),
      ),
    [editForm.subjectId, teacherSubjectSet, teachers],
  );
  const createTeachers = useMemo(
    () =>
      teachers.filter((teacher) =>
        teacherSubjectSet.has(`${teacher.id}:${createForm.subjectId}`),
      ),
    [createForm.subjectId, teacherSubjectSet, teachers],
  );

  const activeClass =
    classes.find((row) => row.id === selectedClassId) ?? classes[0] ?? null;
  const activeTeacher =
    teachers.find((row) => row.id === selectedTeacherId) ?? teachers[0] ?? null;

  const issuesPanel = (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">
        Cek otomatis bentrok, slot kosong, beban guru, JP target, dan
        kesesuaian pola sesi. Klik temuan untuk fokus ke kelas/guru.
      </p>
      {sortedIssues.length === 0 ? (
        <Alert variant="success">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" />
            Tidak ada temuan. Jadwal sesuai target dan tidak ada bentrok.
          </span>
        </Alert>
      ) : (
        <ul className="space-y-1.5">
          {sortedIssues.slice(0, 20).map((issue) => (
            <li key={issue.id}>
              <button
                type="button"
                onClick={() => {
                  if (issue.focus?.type === "class") focusClass(issue.focus.id);
                  else if (issue.focus?.type === "teacher") {
                    focusTeacher(issue.focus.id);
                  }
                }}
                className={cn(
                  "flex w-full items-start gap-2 rounded-lg border px-3 py-2 text-left text-xs transition hover:brightness-95",
                  issue.level === "danger"
                    ? "border-rose-200 bg-rose-50 text-rose-800"
                    : "border-amber-200 bg-amber-50 text-amber-800",
                )}
              >
                <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{issue.message}</span>
              </button>
            </li>
          ))}
          {sortedIssues.length > 20 ? (
            <li className="text-xs text-slate-500">
              +{sortedIssues.length - 20} temuan lainnya.
            </li>
          ) : null}
        </ul>
      )}
    </div>
  );

  return (
    <section className={cn("space-y-4", dirtyCount > 0 && "pb-24")}>
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(16,24,40,0.05)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold text-slate-900">
              <CalendarDays className="h-4 w-4 text-indigo-500" />
              Editor Jadwal Interaktif
              <Badge variant="primary">
                {semester.name} {semester.academicYearName}
              </Badge>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Klik blok untuk edit atau hapus, gunakan Pindah/Tukar, atau klik
              slot kosong untuk menambah jadwal. Perubahan ditahan sebagai
              staged changes hingga Anda menekan Simpan Batch.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => {
                  setViewMode("class");
                  setSelectedId(null);
                  setPanelMode(null);
                  setMode("idle");
                }}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-semibold transition",
                  viewMode === "class"
                    ? "bg-white text-indigo-700 shadow-sm"
                    : "text-slate-500 hover:text-slate-800",
                )}
              >
                Per Kelas
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode("teacher");
                  setSelectedId(null);
                  setPanelMode(null);
                  setMode("idle");
                }}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-semibold transition",
                  viewMode === "teacher"
                    ? "bg-white text-indigo-700 shadow-sm"
                    : "text-slate-500 hover:text-slate-800",
                )}
              >
                Per Guru
              </button>
            </div>
            {dirtyCount > 0 ? (
              <Badge variant="warning">{dirtyCount} perubahan belum disimpan</Badge>
            ) : (
              <Badge variant="success">
                <CheckCircle2 className="h-3 w-3" />
                Tersimpan
              </Badge>
            )}
          </div>
        </div>
      </div>

      {saveError ? (
        <Alert variant="danger" title="Gagal menyimpan perubahan jadwal">
          {saveError}
        </Alert>
      ) : null}
      {actionError ? (
        <Alert variant="danger" title="Perubahan tidak dapat diterapkan">
          {actionError}
        </Alert>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Metric
          label="JP terjadwal"
          value={`${scheduledPeriods} JP`}
          hint={`${items.length} blok jadwal`}
        />
        <Metric
          label="Kapasitas"
          value={`${totalCapacity} JP`}
          hint={`${classes.length} kelas × ${capacityPerClass} JP`}
        />
        <Metric
          label="Coverage"
          value={`${coveragePct}%`}
          hint={`${totalGaps} slot kosong`}
        />
        <Metric
          label="Guru overload"
          value={overloadedTeachers.length}
          hint={`kapasitas ${capacityPerClass} JP/minggu`}
        />
        <Metric
          label="Perlu perhatian"
          value={issues.length}
          hint={issues.length > 0 ? "lihat daftar di bawah" : "jadwal sehat"}
        />
      </div>

      <div
        className={cn(
          "grid gap-4",
          inspectorCollapsed
            ? "xl:grid-cols-[220px_minmax(0,1fr)_56px]"
            : "xl:grid-cols-[220px_minmax(0,1fr)_340px]",
        )}
      >
        <aside className="max-h-[720px] space-y-2 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_1px_3px_rgba(16,24,40,0.05)]">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {viewMode === "class" ? "Daftar Kelas" : "Daftar Guru"}
            </p>
            <Badge variant="neutral">
              {viewMode === "class" ? classes.length : teachers.length}
            </Badge>
          </div>
          <div className="space-y-1.5">
            {viewMode === "class"
              ? classStats.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => focusClass(row.id)}
                    className={cn(
                      "w-full rounded-xl border px-2.5 py-2 text-left transition",
                      selectedClassId === row.id
                        ? "border-indigo-300 bg-indigo-50/70"
                        : "border-slate-200 bg-white hover:border-indigo-200 hover:bg-slate-50",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium text-slate-800">
                        {row.label}
                      </span>
                      <span className="text-xs font-semibold tabular-nums text-slate-600">
                        {row.coverage}%
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={cn(
                          "h-full rounded-full",
                          row.gaps > 0 ? "bg-amber-500" : "bg-emerald-500",
                        )}
                        style={{ width: `${row.coverage}%` }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {row.scheduled}/{row.target} JP · {row.gaps} kosong
                    </p>
                  </button>
                ))
              : teacherStats.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => focusTeacher(row.id)}
                    className={cn(
                      "w-full rounded-xl border px-2.5 py-2 text-left transition",
                      selectedTeacherId === row.id
                        ? "border-indigo-300 bg-indigo-50/70"
                        : "border-slate-200 bg-white hover:border-indigo-200 hover:bg-slate-50",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium text-slate-800">
                        {row.name}
                      </span>
                      <span
                        className={cn(
                          "text-xs font-semibold tabular-nums",
                          row.overloaded ? "text-red-600" : "text-slate-600",
                        )}
                      >
                        {row.total} JP
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {row.overloaded
                        ? `Melebihi kapasitas ${capacityPerClass} JP`
                        : `Kapasitas ${capacityPerClass} JP`}
                    </p>
                  </button>
                ))}
          </div>
        </aside>

        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_1px_3px_rgba(16,24,40,0.05)]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                {viewMode === "class"
                  ? activeClass?.label ?? "Kelas"
                  : activeTeacher?.name ?? "Guru"}
              </p>
              <p className="text-xs text-slate-500">
                {visibleRows.length} blok ·{" "}
                {visibleRows.reduce((sum, row) => sum + duration(row), 0)} JP
              </p>
            </div>
            {mode === "move" && selectedRow ? (
              <Alert variant="info" className="py-1.5 text-xs">
                Mode pindah: klik slot kosong tujuan untuk{" "}
                <span className="font-semibold">
                  {subjectById.get(selectedRow.subjectId)?.name}
                </span>{" "}
                ({duration(selectedRow)} JP).
              </Alert>
            ) : mode === "swap" && selectedRow ? (
              <Alert variant="info" className="py-1.5 text-xs">
                Mode tukar: klik blok lain dengan durasi{" "}
                {duration(selectedRow)} JP. Slot kosong tidak dapat dipilih.
              </Alert>
            ) : null}
            {mode !== "idle" ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setMode("idle");
                  setActionError(null);
                }}
              >
                Batal {mode === "move" ? "pindah" : "tukar"}
              </Button>
            ) : null}
          </div>

          {periodNumbers.length === 0 ? (
            <Alert variant="warning">
              Belum ada susunan jam pelajaran pada semester ini. Atur di menu
              Atur Jam &amp; Istirahat.
            </Alert>
          ) : (
            <div className="overflow-x-auto">
              <div
                className="min-w-[760px]"
                style={{
                  display: "grid",
                  gridTemplateColumns: `76px repeat(${dayInfo.length}, minmax(110px, 1fr))`,
                  gridTemplateRows: `auto repeat(${periodNumbers.length}, minmax(62px, auto))`,
                  gap: "4px",
                }}
              >
                <div />
                {dayInfo.map((day, dayIndex) => (
                  <div
                    key={`head-${day.dayOfWeek}`}
                    className="rounded-lg bg-slate-100 px-2 py-2 text-center text-xs font-semibold text-slate-700"
                    style={{ gridColumn: dayIndex + 2, gridRow: 1 }}
                  >
                    {DAY_NAMES[day.dayOfWeek - 1]}
                    <span className="ml-1 font-normal text-slate-400">
                      {day.lessonPeriods.length} JP
                    </span>
                  </div>
                ))}

                {periodNumbers.map((periodNumber, rowIndex) => {
                  const gridRow = rowIndex + 2;
                  return (
                    <div key={`row-${periodNumber}`} className="contents">
                      <div
                        style={{ gridColumn: 1, gridRow }}
                        className="flex flex-col justify-center rounded-lg bg-slate-50 px-2 py-1.5 text-center"
                      >
                        <span className="text-[11px] font-semibold text-slate-600">
                          Jam {periodNumber}
                        </span>
                        <span className="text-[9px] text-slate-400">
                          {periodTimeByNumber.get(periodNumber) ?? ""}
                        </span>
                      </div>
                      {dayInfo.map((day, dayIndex) => {
                        if (!day.lessonSet.has(periodNumber)) {
                          return (
                            <div
                              key={`empty-na-${day.dayOfWeek}-${periodNumber}`}
                              style={{ gridColumn: dayIndex + 2, gridRow }}
                              className="rounded-lg bg-slate-50/60"
                            />
                          );
                        }
                        const block = visibleBlockBySlot.get(
                          `${day.dayOfWeek}:${periodNumber}`,
                        );
                        if (block) {
                          if (block.periodStart !== periodNumber) return null;
                          const startIndex = periodNumbers.indexOf(
                            block.periodStart,
                          );
                          const endIndex = periodNumbers.indexOf(block.periodEnd);
                          const span = Math.max(1, endIndex - startIndex + 1);
                          const selected = block.id === selectedId;
                          const durationValue = duration(block);
                          const canSwap =
                            mode === "swap" &&
                            selectedRow &&
                            block.id !== selectedRow.id &&
                            durationValue === duration(selectedRow);
                          return (
                            <article
                              key={block.id}
                              draggable
                              onDragStart={(event) => {
                                setDraggingId(block.id);
                                event.dataTransfer.effectAllowed = "move";
                                event.dataTransfer.setData("text/plain", block.id);
                              }}
                              onDragEnd={() => setDraggingId(null)}
                              onDragOver={(event) => {
                                if (
                                  draggingId &&
                                  draggingId !== block.id &&
                                  duration(
                                    items.find((row) => row.id === draggingId) ?? block,
                                  ) === durationValue
                                ) {
                                  event.preventDefault();
                                }
                              }}
                              onDrop={(event) => {
                                event.preventDefault();
                                const dragged =
                                  event.dataTransfer.getData("text/plain") ||
                                  draggingId;
                                setDraggingId(null);
                                if (dragged && dragged !== block.id) {
                                  attemptSwap(dragged, block.id);
                                }
                              }}
                              onClick={() => handleBlockClick(block)}
                              style={{
                                gridColumn: dayIndex + 2,
                                gridRow: `${gridRow} / span ${span}`,
                              }}
                              className={cn(
                                "z-10 flex min-h-14 cursor-pointer flex-col justify-center rounded-lg border border-l-4 p-2 text-left shadow-sm transition",
                                selected
                                  ? "border-indigo-400 border-l-indigo-600 bg-indigo-50 ring-2 ring-indigo-300"
                                  : canSwap
                                    ? "border-amber-400 border-l-amber-500 bg-amber-50"
                                    : cn(
                                        colorForSubject(
                                          subjectById.get(block.subjectId)?.name ??
                                            "Mapel",
                                        ),
                                        "hover:brightness-95",
                                      ),
                              )}
                            >
                              <div className="flex items-start justify-between gap-1">
                                <p className="line-clamp-1 text-xs font-semibold text-slate-900">
                                  {subjectById.get(block.subjectId)?.name ?? "Mapel"}
                                </p>
                                <GripVertical className="h-3 w-3 shrink-0 text-slate-400" />
                              </div>
                              <p className="mt-0.5 truncate text-[10px] text-slate-600">
                                {viewMode === "class"
                                  ? teacherById.get(block.teacherId)?.name ?? "Guru"
                                  : classById.get(block.classId)?.label ?? "Kelas"}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[9px] text-slate-500">
                                <span>
                                  {durationValue} JP
                                  {block.periodEnd > block.periodStart
                                    ? ` (${block.periodStart}–${block.periodEnd})`
                                    : ` (${block.periodStart})`}
                                </span>
                                {block.room ? <span>· {block.room}</span> : null}
                              </div>
                            </article>
                          );
                        }

                        const moveCandidate =
                          mode === "move" && selectedRow
                            ? {
                                ...selectedRow,
                                dayOfWeek: day.dayOfWeek,
                                periodStart: periodNumber,
                                periodEnd:
                                  periodNumber + duration(selectedRow) - 1,
                              }
                            : null;
                        const moveValid =
                          moveCandidate &&
                          !placementError(moveCandidate, new Set([selectedRow!.id]));
                        return (
                          <button
                            key={`empty-${day.dayOfWeek}-${periodNumber}`}
                            type="button"
                            style={{ gridColumn: dayIndex + 2, gridRow }}
                            onDragOver={(event) => {
                              if (draggingId) event.preventDefault();
                            }}
                            onDrop={(event) => {
                              event.preventDefault();
                              const dragged =
                                event.dataTransfer.getData("text/plain") ||
                                draggingId;
                              setDraggingId(null);
                              if (dragged) {
                                attemptMove(dragged, day.dayOfWeek, periodNumber);
                              }
                            }}
                            onClick={() =>
                              handleEmptyClick(day.dayOfWeek, periodNumber)
                            }
                            className={cn(
                              "flex min-h-14 items-center justify-center rounded-lg border border-dashed text-xs transition",
                              mode === "move"
                                ? moveValid
                                  ? "border-emerald-400 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                  : "border-slate-200 bg-slate-50/40 text-slate-300"
                                : "border-slate-200 bg-white/60 text-transparent hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-500",
                            )}
                          >
                            {mode === "move"
                              ? moveValid
                                ? `Pindah ke sini`
                                : "—"
                              : "+"}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <aside
          className={cn(
            "max-h-[720px] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(16,24,40,0.05)]",
            inspectorCollapsed ? "p-1.5" : "p-3",
          )}
        >
          {inspectorCollapsed ? (
            <button
              type="button"
              aria-label="Buka inspector"
              title="Buka inspector"
              onClick={() => setInspectorCollapsed(false)}
              className="flex h-11 w-full items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-slate-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="grid flex-1 grid-cols-2 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                  <button
                    type="button"
                    onClick={() => setInspectorTab("detail")}
                    className={cn(
                      "rounded-md px-2 py-1.5 text-xs font-semibold transition",
                      inspectorTab === "detail"
                        ? "bg-white text-indigo-700 shadow-sm"
                        : "text-slate-500 hover:text-slate-800",
                    )}
                  >
                    Detail Blok
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectorTab("issues")}
                    className={cn(
                      "flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold transition",
                      inspectorTab === "issues"
                        ? "bg-white text-indigo-700 shadow-sm"
                        : "text-slate-500 hover:text-slate-800",
                    )}
                  >
                    Perlu Perhatian
                    {issues.length > 0 ? (
                      <span className="rounded-full bg-amber-100 px-1.5 text-[10px] tabular-nums text-amber-800">
                        {issues.length}
                      </span>
                    ) : null}
                  </button>
                </div>
                <button
                  type="button"
                  aria-label="Ringkas inspector"
                  title="Ringkas inspector"
                  onClick={() => setInspectorCollapsed(true)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-50 hover:text-slate-800"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              {inspectorTab === "issues" ? (
                issuesPanel
              ) : (
                <div className="space-y-3">
          {panelMode === "create" ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-900">
                  Tambah Jadwal
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setPanelMode(null);
                    setCreateError(null);
                  }}
                >
                  Batal
                </Button>
              </div>
              <p className="text-xs text-slate-500">
                Slot: {DAY_NAMES[createForm.dayOfWeek - 1]} jam{" "}
                {createForm.periodStart}
              </p>
              <Field label="Kelas" htmlFor="editor-create-class">
                <Select
                  id="editor-create-class"
                  value={createForm.classId}
                  onChange={(event) =>
                    setCreateForm((prev) => ({
                      ...prev,
                      classId: event.target.value,
                    }))
                  }
                >
                  {classes.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Mapel" htmlFor="editor-create-subject">
                <Select
                  id="editor-create-subject"
                  value={createForm.subjectId}
                  onChange={(event) =>
                    setCreateForm((prev) => ({
                      ...prev,
                      subjectId: event.target.value,
                      teacherId: "",
                    }))
                  }
                >
                  <option value="">Pilih mapel</option>
                  {subjects.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.code} — {row.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Guru" htmlFor="editor-create-teacher">
                <Select
                  id="editor-create-teacher"
                  value={createForm.teacherId}
                  onChange={(event) =>
                    setCreateForm((prev) => ({
                      ...prev,
                      teacherId: event.target.value,
                    }))
                  }
                >
                  <option value="">Pilih guru</option>
                  {createTeachers.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Hari" htmlFor="editor-create-day">
                  <Select
                    id="editor-create-day"
                    value={createForm.dayOfWeek}
                    onChange={(event) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        dayOfWeek: Number(event.target.value),
                      }))
                    }
                  >
                    {dayInfo.map((day) => (
                      <option key={day.dayOfWeek} value={day.dayOfWeek}>
                        {DAY_NAMES[day.dayOfWeek - 1]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Jam mulai" htmlFor="editor-create-start">
                  <Input
                    id="editor-create-start"
                    type="number"
                    min={1}
                    max={20}
                    value={createForm.periodStart}
                    onChange={(event) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        periodStart: Number(event.target.value),
                      }))
                    }
                  />
                </Field>
                <Field label="Durasi JP" htmlFor="editor-create-duration">
                  <Input
                    id="editor-create-duration"
                    type="number"
                    min={1}
                    max={20}
                    value={createForm.duration}
                    onChange={(event) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        duration: Number(event.target.value),
                      }))
                    }
                  />
                </Field>
                <Field label="Ruang" htmlFor="editor-create-room">
                  <Input
                    id="editor-create-room"
                    value={createForm.room}
                    onChange={(event) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        room: event.target.value,
                      }))
                    }
                  />
                </Field>
              </div>
              {createError ? (
                <Alert variant="danger">{createError}</Alert>
              ) : null}
              <Button
                type="button"
                className="w-full"
                onClick={handleCreateSubmit}
              >
                <Plus className="h-4 w-4" />
                Tambah ke Jadwal
              </Button>
            </div>
          ) : selectedRow ? (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {subjectById.get(selectedRow.subjectId)?.name ?? "Mapel"}
                  </p>
                  <p className="text-xs text-slate-500">
                    {classById.get(selectedRow.classId)?.label ?? "Kelas"} ·{" "}
                    {teacherById.get(selectedRow.teacherId)?.name ?? "Guru"}
                  </p>
                </div>
                <Badge variant="primary">{duration(selectedRow)} JP</Badge>
              </div>

              {selectedTarget ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  <p>
                    Target: {selectedTarget.weeklyPeriods} JP ·{" "}
                    {selectedTarget.source === "override"
                      ? "Override"
                      : selectedTarget.source === "global"
                        ? "Pola Global"
                        : "Fleksibel"}
                  </p>
                  {selectedTarget.patterns.length > 0 ? (
                    <p className="mt-0.5 text-slate-500">
                      Pola target:{" "}
                      {selectedTarget.patterns
                        .map((sizes) => formatPattern([...sizes].sort((a, b) => b - a)))
                        .join(" / ")}
                    </p>
                  ) : null}
                </div>
              ) : (
                <Alert variant="warning" className="text-xs">
                  Jadwal ini tidak memiliki target pembagian kurikulum.
                </Alert>
              )}

              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant={mode === "move" ? "primary" : "secondary"}
                  size="sm"
                  onClick={() => {
                    setMode(mode === "move" ? "idle" : "move");
                    setActionError(null);
                  }}
                >
                  <Move className="h-3.5 w-3.5" />
                  Pindah
                </Button>
                <Button
                  type="button"
                  variant={mode === "swap" ? "primary" : "secondary"}
                  size="sm"
                  onClick={() => {
                    setMode(mode === "swap" ? "idle" : "swap");
                    setActionError(null);
                  }}
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  Tukar
                </Button>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <Field label="Mapel" htmlFor="editor-edit-subject">
                  <Select
                    id="editor-edit-subject"
                    value={editForm.subjectId}
                    onChange={(event) =>
                      setEditForm((prev) => ({
                        ...prev,
                        subjectId: event.target.value,
                      }))
                    }
                  >
                    {subjects.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.code} — {row.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Guru" htmlFor="editor-edit-teacher">
                  <Select
                    id="editor-edit-teacher"
                    value={editForm.teacherId}
                    onChange={(event) =>
                      setEditForm((prev) => ({
                        ...prev,
                        teacherId: event.target.value,
                      }))
                    }
                  >
                    <option value="">Pilih guru</option>
                    {editTeachers.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.name}
                      </option>
                    ))}
                    {editForm.teacherId &&
                    !editTeachers.some((row) => row.id === editForm.teacherId) ? (
                      <option value={editForm.teacherId}>
                        {teacherById.get(editForm.teacherId)?.name ?? "Guru"}
                      </option>
                    ) : null}
                  </Select>
                </Field>
                <Field label="Kelas" htmlFor="editor-edit-class">
                  <Select
                    id="editor-edit-class"
                    value={editForm.classId}
                    onChange={(event) =>
                      setEditForm((prev) => ({
                        ...prev,
                        classId: event.target.value,
                      }))
                    }
                  >
                    {classes.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Hari" htmlFor="editor-edit-day">
                    <Select
                      id="editor-edit-day"
                      value={editForm.dayOfWeek}
                      onChange={(event) =>
                        setEditForm((prev) => ({
                          ...prev,
                          dayOfWeek: Number(event.target.value),
                        }))
                      }
                    >
                      {dayInfo.map((day) => (
                        <option key={day.dayOfWeek} value={day.dayOfWeek}>
                          {DAY_NAMES[day.dayOfWeek - 1]}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Jam mulai" htmlFor="editor-edit-start">
                    <Input
                      id="editor-edit-start"
                      type="number"
                      min={1}
                      max={20}
                      value={editForm.periodStart}
                      onChange={(event) =>
                        setEditForm((prev) => ({
                          ...prev,
                          periodStart: Number(event.target.value),
                        }))
                      }
                    />
                  </Field>
                  <Field
                    label="Durasi JP"
                    htmlFor="editor-edit-duration"
                    hint={`Selesai jam ${editForm.periodStart + editForm.duration - 1}`}
                  >
                    <Input
                      id="editor-edit-duration"
                      type="number"
                      min={1}
                      max={20}
                      value={editForm.duration}
                      onChange={(event) =>
                        setEditForm((prev) => ({
                          ...prev,
                          duration: Number(event.target.value),
                        }))
                      }
                    />
                  </Field>
                  <Field label="Ruang" htmlFor="editor-edit-room">
                    <Input
                      id="editor-edit-room"
                      value={editForm.room}
                      onChange={(event) =>
                        setEditForm((prev) => ({
                          ...prev,
                          room: event.target.value,
                        }))
                      }
                    />
                  </Field>
                </div>
              </div>

              {editError ? <Alert variant="danger">{editError}</Alert> : null}

              <Button
                type="button"
                className="w-full"
                onClick={handleEditSubmit}
              >
                Terapkan Perubahan
              </Button>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                {duration(selectedRow) > 1 ? (
                  <div className="flex items-end gap-2">
                    <Field label="Pecah setelah JP" htmlFor="editor-split">
                      <Input
                        id="editor-split"
                        type="number"
                        min={1}
                        max={duration(selectedRow) - 1}
                        value={splitAfter}
                        onChange={(event) =>
                          setSplitAfter(Number(event.target.value))
                        }
                      />
                    </Field>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="mb-0.5"
                      onClick={handleSplit}
                    >
                      <Scissors className="h-3.5 w-3.5" />
                      Pecah
                    </Button>
                  </div>
                ) : null}
                {adjacentRow ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    onClick={handleMerge}
                  >
                    <Merge className="h-3.5 w-3.5" />
                    Gabung dengan blok {duration(adjacentRow)} JP bersebelahan
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  className="w-full"
                  onClick={handleDeleteSelected}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus Blok
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-4 text-sm text-slate-500">
              <p className="font-medium text-slate-700">
                Pilih blok jadwal atau slot kosong
              </p>
              <p className="text-xs">
                Klik blok di kalender untuk melihat inspector, memindahkan,
                menukar, mengubah JP, memecah, menggabung, atau menghapus.
                Klik slot kosong untuk menambah jadwal di slot tersebut.
              </p>
            </div>
          )}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {dirtyCount > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-4px_16px_rgba(16,24,40,0.08)] backdrop-blur">
          <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-medium text-amber-800">
              <Badge variant="pending">{dirtyCount} perubahan belum disimpan</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={undo}
                disabled={history.length === 0}
              >
                <Undo2 className="h-3.5 w-3.5" />
                Undo
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={redo}
                disabled={future.length === 0}
              >
                <Redo2 className="h-3.5 w-3.5" />
                Redo
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={discardChanges}
              >
                Batal
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleSave}
                disabled={isPending}
              >
                <Save className="h-3.5 w-3.5" />
                {isPending ? "Menyimpan..." : "Simpan Batch"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
