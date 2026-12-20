import {
  BoolVar,
  CpModel,
  CpSat,
  setCloudNoticeEnabled,
  sum,
  weightedSum,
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
  if (assignment.sessionSizes && assignment.sessionSizes.length > 0) {
    return Math.max(...assignment.sessionSizes);
  }
  return Math.max(1, maxConsecutive);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function isStrictAssignment(assignment: GeneratorAssignment) {
  return Boolean(assignment.sessionSizes && assignment.sessionSizes.length > 0);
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

  type StrictAssignment = {
    assignment: GeneratorAssignment;
    sessions: StartEntry[][];
  };

  const strictAssignments: StrictAssignment[] = [];

  for (const assignment of input.assignments) {
    if (!isStrictAssignment(assignment)) continue;
    const demand = Math.max(
      0,
      assignment.weeklyPeriods - assignment.existingPeriods,
    );
    if (demand <= 0) continue;
    const configuredSizes = assignment.sessionSizes ?? [];
    const sizes: number[] = [];
    let remaining = demand;
    for (const sessionSize of configuredSizes) {
      if (remaining <= 0) break;
      const size = Math.min(sessionSize, remaining);
      sizes.push(size);
      remaining -= size;
    }
    if (remaining > 0) sizes.push(remaining);
    const assignmentEntries = byAssignment.get(assignment.id) ?? [];
    const allStarts: StartEntry[] = [];
    const sessionStartsList: StartEntry[][] = [];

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
      }
      sessionStartsList.push(starts);
      allStarts.push(...starts);
    }

    strictAssignments.push({ assignment, sessions: sessionStartsList });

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

  // Preferensi lunak: sesi dari assignment yang sama diutamakan beda hari,
  // dan bila terpaksa satu hari diutamakan tidak bersambung langsung.
  const penaltyVars: BoolVar[] = [];
  const penaltyWeights: number[] = [];
  const SAME_DAY_SESSION_PENALTY = 1000;
  const ADJACENT_SESSION_PENALTY = 50;

  for (const { assignment, sessions } of strictAssignments) {
    for (let first = 0; first < sessions.length; first += 1) {
      for (let second = first + 1; second < sessions.length; second += 1) {
        for (const dayOfWeek of dayPeriods.keys()) {
          const firstStarts = sessions[first]
            .filter((entry) => entry.dayOfWeek === dayOfWeek)
            .map((entry) => entry.variable);
          const secondStarts = sessions[second]
            .filter((entry) => entry.dayOfWeek === dayOfWeek)
            .map((entry) => entry.variable);
          if (firstStarts.length === 0 || secondStarts.length === 0) continue;
          const penalty = model.newBoolVar(
            `same_day_${assignment.id}_${first}_${second}_${dayOfWeek}`,
          );
          const vars = [penalty, ...firstStarts, ...secondStarts];
          const coeffs = [
            1,
            ...firstStarts.map(() => -1),
            ...secondStarts.map(() => -1),
          ];
          model.addLinearConstraint(weightedSum(vars, coeffs), -1, 1);
          penaltyVars.push(penalty);
          penaltyWeights.push(SAME_DAY_SESSION_PENALTY);
        }
      }
    }

    for (const session of sessions) {
      for (const startEntry of session) {
        const after = xLookup.get(
          `${assignment.id}:${startEntry.dayOfWeek}:${
            startEntry.period + startEntry.size
          }`,
        );
        if (!after) continue;
        const penalty = model.newBoolVar(
          `adjacent_${assignment.id}_${startEntry.dayOfWeek}_${startEntry.period}_${startEntry.size}`,
        );
        model.addLinearConstraint(
          weightedSum(
            [penalty, startEntry.variable, after],
            [1, -1, -1],
          ),
          -1,
          1,
        );
        penaltyVars.push(penalty);
        penaltyWeights.push(ADJACENT_SESSION_PENALTY);
      }
    }
  }

  if (penaltyVars.length > 0) {
    model.minimize(weightedSum(penaltyVars, penaltyWeights));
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
          ? "Konfigurasi tidak feasible: tidak ada penempatan yang memenuhi seluruh hard constraint (bentrok guru/kelas atau blok sesi tidak muat)."
          : mappedStatus === "UNKNOWN"
            ? `Solver melewati batas waktu ${timeLimit} detik sebelum menemukan solusi penuh. Coba naikkan batas waktu solver.`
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
