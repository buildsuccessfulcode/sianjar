import {
  BoolVar,
  CpModel,
  CpSat,
  setCloudNoticeEnabled,
  sum,
  type CpResult,
} from "or-tools-wasm/cp-sat";

import type { GeneratorAssignment, GeneratorInput } from "./types";

setCloudNoticeEnabled(false);

type Placement = {
  assignment: GeneratorAssignment;
  dayOfWeek: number;
  period: number;
};

export type CpSatStatus =
  | "OPTIMAL"
  | "FEASIBLE"
  | "INFEASIBLE"
  | "UNKNOWN"
  | "ERROR";

export type CpSatSolveOutcome = {
  status: CpSatStatus;
  placements: Placement[];
  wallTimeSeconds?: number;
  message?: string;
};

export type HintPlacement = {
  assignmentId: string;
  dayOfWeek: number;
  period: number;
};

type RequiredSlot = { dayOfWeek: number; period: number };

type VarEntry = {
  assignment: GeneratorAssignment;
  dayOfWeek: number;
  period: number;
  variable: BoolVar;
};

const DEFAULT_TIME_LIMIT_SECONDS = 20;

function capFor(assignment: GeneratorAssignment, maxConsecutive: number) {
  if (assignment.sessionPeriods && assignment.sessionPeriods > 0) {
    return assignment.sessionPeriods;
  }
  return Math.max(1, maxConsecutive);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function isStrictAssignment(assignment: GeneratorAssignment) {
  return (
    typeof assignment.sessionPeriods === "number" &&
    assignment.sessionPeriods > 1
  );
}

function sessionSizesFor(demand: number, sessionPeriods: number) {
  const sizes: number[] = [];
  const full = Math.floor(demand / sessionPeriods);
  for (let index = 0; index < full; index += 1) sizes.push(sessionPeriods);
  const remainder = demand % sessionPeriods;
  if (remainder > 0) sizes.push(remainder);
  return sizes;
}

function consecutiveWindows(periods: number[], size: number) {
  const sorted = [...periods].sort((a, b) => a - b);
  const windows: number[][] = [];
  for (let index = 0; index + size <= sorted.length; index += 1) {
    let isContiguous = true;
    for (let offset = 1; offset < size; offset += 1) {
      if (sorted[index + offset] !== sorted[index] + offset) {
        isContiguous = false;
        break;
      }
    }
    if (isContiguous) windows.push(sorted.slice(index, index + size));
  }
  return windows;
}

export async function solveWithCpSat(
  input: GeneratorInput,
  hint: HintPlacement[],
): Promise<CpSatSolveOutcome> {
  const dayPeriods = new Map<number, number[]>();
  for (const day of input.days) {
    const periods = [...new Set(day.periods)].sort((a, b) => a - b);
    if (periods.length > 0) dayPeriods.set(day.dayOfWeek, periods);
  }
  if (dayPeriods.size === 0) {
    return {
      status: "INFEASIBLE",
      placements: [],
      message: "Belum ada hari aktif dengan jam pelajaran.",
    };
  }

  const teacherBusy = new Set<string>();
  const classBusy = new Set<string>();
  for (const item of input.busy) {
    teacherBusy.add(`${item.teacherId}:${item.dayOfWeek}:${item.period}`);
    classBusy.add(`${item.classId}:${item.dayOfWeek}:${item.period}`);
  }

  const model = new CpModel();
  const entries: VarEntry[] = [];
  const byAssignment = new Map<string, VarEntry[]>();
  const byClassSlot = new Map<string, VarEntry[]>();
  const byTeacherSlot = new Map<string, BoolVar[]>();

  const classIds = new Set<string>();

  for (const assignment of input.assignments) {
    const demand = Math.max(
      0,
      assignment.weeklyPeriods - assignment.existingPeriods,
    );
    if (demand <= 0) continue;
    classIds.add(assignment.classId);
    for (const [dayOfWeek, periods] of dayPeriods) {
      for (const period of periods) {
        if (teacherBusy.has(`${assignment.teacherId}:${dayOfWeek}:${period}`)) {
          continue;
        }
        if (classBusy.has(`${assignment.classId}:${dayOfWeek}:${period}`)) {
          continue;
        }
        const variable = model.newBoolVar(
          `x_${assignment.id}_${dayOfWeek}_${period}`,
        );
        const entry: VarEntry = {
          assignment,
          dayOfWeek,
          period,
          variable,
        };
        entries.push(entry);

        const assignmentKey = assignment.id;
        const assignmentList = byAssignment.get(assignmentKey) ?? [];
        assignmentList.push(entry);
        byAssignment.set(assignmentKey, assignmentList);

        const classSlotKey = `${assignment.classId}:${dayOfWeek}:${period}`;
        const classList = byClassSlot.get(classSlotKey) ?? [];
        classList.push(entry);
        byClassSlot.set(classSlotKey, classList);

        const teacherSlotKey = `${assignment.teacherId}:${dayOfWeek}:${period}`;
        const teacherList = byTeacherSlot.get(teacherSlotKey) ?? [];
        teacherList.push(variable);
        byTeacherSlot.set(teacherSlotKey, teacherList);
      }
    }
  }

  if (entries.length === 0) {
    return {
      status: "INFEASIBLE",
      placements: [],
      message: "Tidak ada slot yang dapat ditempati untuk konfigurasi ini.",
    };
  }

  const xLookup = new Map<string, BoolVar>();
  for (const entry of entries) {
    xLookup.set(
      `${entry.assignment.id}:${entry.dayOfWeek}:${entry.period}`,
      entry.variable,
    );
  }

  type StartEntry = {
    variable: BoolVar;
    dayOfWeek: number;
    period: number;
    size: number;
  };

  for (const assignment of input.assignments) {
    if (!isStrictAssignment(assignment)) continue;
    const demand = Math.max(
      0,
      assignment.weeklyPeriods - assignment.existingPeriods,
    );
    if (demand <= 0) continue;
    const sessionPeriods = assignment.sessionPeriods as number;
    if (demand < sessionPeriods) {
      return {
        status: "INFEASIBLE",
        placements: [],
        message: `Jatah ${assignment.classLabel} · ${assignment.subjectName} hanya ${demand} JP, lebih kecil dari JP per pertemuan ${sessionPeriods}.`,
      };
    }
    const assignmentEntries = byAssignment.get(assignment.id) ?? [];
    const sizes = sessionSizesFor(demand, sessionPeriods);
    const allStarts: StartEntry[] = [];

    for (let sessionIndex = 0; sessionIndex < sizes.length; sessionIndex += 1) {
      const size = sizes[sessionIndex];
      const starts: StartEntry[] = [];
      for (const [dayOfWeek, periods] of dayPeriods) {
        const periodSet = new Set(periods);
        for (const start of periods) {
          let fits = true;
          for (let offset = 0; offset < size; offset += 1) {
            const period = start + offset;
            if (!periodSet.has(period)) {
              fits = false;
              break;
            }
            if (!xLookup.has(`${assignment.id}:${dayOfWeek}:${period}`)) {
              fits = false;
              break;
            }
          }
          if (!fits) continue;
          const variable = model.newBoolVar(
            `s_${assignment.id}_${sessionIndex}_${dayOfWeek}_${start}`,
          );
          starts.push({ variable, dayOfWeek, period: start, size });
        }
      }
      if (starts.length === 0) {
        return {
          status: "INFEASIBLE",
          placements: [],
          message: `Tidak ada blok ${size} JP berurutan yang muat untuk ${assignment.classLabel} · ${assignment.subjectName}.`,
        };
      }
      model.addExactlyOne(starts.map((entry) => entry.variable));
      for (const startEntry of starts) {
        for (let offset = 0; offset < size; offset += 1) {
          const x = xLookup.get(
            `${assignment.id}:${startEntry.dayOfWeek}:${
              startEntry.period + offset
            }`,
          );
          if (x) model.addImplication(startEntry.variable, x);
        }
        const before = xLookup.get(
          `${assignment.id}:${startEntry.dayOfWeek}:${
            startEntry.period - 1
          }`,
        );
        const after = xLookup.get(
          `${assignment.id}:${startEntry.dayOfWeek}:${
            startEntry.period + size
          }`,
        );
        if (before) model.addAtMostOne([startEntry.variable, before]);
        if (after) model.addAtMostOne([startEntry.variable, after]);
      }
      allStarts.push(...starts);
    }

    for (const entry of assignmentEntries) {
      const covering = allStarts
        .filter(
          (startEntry) =>
            startEntry.dayOfWeek === entry.dayOfWeek &&
            entry.period >= startEntry.period &&
            entry.period < startEntry.period + startEntry.size,
        )
        .map((startEntry) => startEntry.variable);
      if (covering.length === 0) {
        model.addLinearConstraint(entry.variable, 0, 0);
      } else {
        model.addEquality(entry.variable, sum(covering));
      }
    }
  }

  const requiredSlots: RequiredSlot[] = [];
  for (const [dayOfWeek, periods] of dayPeriods) {
    for (const period of periods) {
      requiredSlots.push({ dayOfWeek, period });
    }
  }

  let impossible = false;
  for (const classId of classIds) {
    for (const slot of requiredSlots) {
      const key = `${classId}:${slot.dayOfWeek}:${slot.period}`;
      if (classBusy.has(key)) continue;
      const candidates = byClassSlot.get(key) ?? [];
      if (candidates.length === 0) {
        impossible = true;
        break;
      }
      model.addExactlyOne(candidates.map((entry) => entry.variable));
    }
    if (impossible) break;
  }
  if (impossible) {
    return {
      status: "INFEASIBLE",
      placements: [],
      message: "Ada slot kelas tanpa guru/mapel yang dapat mengisinya.",
    };
  }

  for (const assignment of input.assignments) {
    const demand = Math.max(
      0,
      assignment.weeklyPeriods - assignment.existingPeriods,
    );
    if (demand <= 0) continue;
    const assignmentVars = (byAssignment.get(assignment.id) ?? []).map(
      (entry) => entry.variable,
    );
    if (assignmentVars.length < demand) {
      return {
        status: "INFEASIBLE",
        placements: [],
        message: `Tidak cukup slot untuk ${assignment.classLabel} · ${assignment.subjectName}.`,
      };
    }
    model.addLinearConstraint(sum(assignmentVars), demand, demand);
  }

  for (const list of byTeacherSlot.values()) {
    if (list.length > 1) model.addAtMostOne(list);
  }

  for (const [assignmentId, assignmentEntries] of byAssignment) {
    const assignment = input.assignments.find(
      (item) => item.id === assignmentId,
    );
    if (!assignment) continue;
    if (isStrictAssignment(assignment)) continue;
    const cap = capFor(assignment, input.maxConsecutive);
    const periodsByDay = new Map<number, Map<number, BoolVar>>();
    for (const entry of assignmentEntries) {
      const periodMap = periodsByDay.get(entry.dayOfWeek) ?? new Map();
      periodMap.set(entry.period, entry.variable);
      periodsByDay.set(entry.dayOfWeek, periodMap);
    }
    for (const [dayOfWeek, periodMap] of periodsByDay) {
      const configured = dayPeriods.get(dayOfWeek) ?? [];
      for (const window of consecutiveWindows(configured, cap + 1)) {
        const windowVars = window
          .map((period) => periodMap.get(period))
          .filter((variable): variable is BoolVar => Boolean(variable));
        if (windowVars.length > cap) {
          model.addLinearConstraint(sum(windowVars), 0, cap);
        }
      }
    }
  }

  const hintKeys = new Set(
    hint.map(
      (placement) =>
        `${placement.assignmentId}:${placement.dayOfWeek}:${placement.period}`,
    ),
  );
  for (const entry of entries) {
    const key = `${entry.assignment.id}:${entry.dayOfWeek}:${entry.period}`;
    model.addHint(entry.variable, hintKeys.has(key));
  }

  const timeLimit = clamp(
    input.timeLimitSeconds ?? DEFAULT_TIME_LIMIT_SECONDS,
    1,
    120,
  );

  let result: CpResult;
  try {
    result = await CpSat.solve(model, {
      numWorkers: 1,
      maxTimeInSeconds: timeLimit,
      randomSeed: 1,
      executor: "direct",
    });
  } catch (error) {
    return {
      status: "ERROR",
      placements: [],
      message:
        error instanceof Error
          ? error.message
          : "Solver CP-SAT gagal dijalankan.",
    };
  }

  const statusName = result.statusName();
  const wallTimeSeconds = result.wallTime;
  const mappedStatus: CpSatStatus =
    statusName === "OPTIMAL" || statusName === "FEASIBLE"
      ? statusName
      : statusName === "INFEASIBLE"
        ? "INFEASIBLE"
        : statusName === "UNKNOWN"
          ? "UNKNOWN"
          : "ERROR";

  if (!result.hasSolution || (mappedStatus !== "OPTIMAL" && mappedStatus !== "FEASIBLE")) {
    return {
      status: mappedStatus,
      placements: [],
      wallTimeSeconds,
      message:
        mappedStatus === "INFEASIBLE"
          ? "Konfigurasi tidak feasible: bentrok guru atau blok pertemuan tidak muat."
          : mappedStatus === "UNKNOWN"
            ? `Solver melewati batas waktu ${timeLimit} detik sebelum menemukan solusi penuh.`
            : "Solver tidak mengembalikan solusi yang valid.",
    };
  }

  const placements: Placement[] = [];
  for (const entry of entries) {
    if (result.booleanValue(entry.variable)) {
      placements.push({
        assignment: entry.assignment,
        dayOfWeek: entry.dayOfWeek,
        period: entry.period,
      });
    }
  }

  return { status: mappedStatus, placements, wallTimeSeconds };
}
