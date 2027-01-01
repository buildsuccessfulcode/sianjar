import {
  BoolVar,
  CpModel,
  CpSat,
  setCloudNoticeEnabled,
  sum,
  weightedSum,
  type CpResult,
} from "or-tools-wasm/cp-sat";

import {
  formatPattern,
  maxRunPerDay,
  patternFitsDistinctDays,
  resolvePatternsForDemand,
} from "./patterns";
import type {
  GeneratorAssignment,
  GeneratorInput,
  GeneratorSelectedPattern,
} from "./types";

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
  selectedPatterns?: GeneratorSelectedPattern[];
  wallTimeSeconds?: number;
  message?: string;
};

export type HintPlacement = {
  assignmentId: string;
  dayOfWeek: number;
  period: number;
};

type RequiredSlot = { dayOfWeek: number; period: number };

type FlexibleEntry = {
  assignment: GeneratorAssignment;
  dayOfWeek: number;
  period: number;
  variable: BoolVar;
};

type StartWindow = {
  dayOfWeek: number;
  period: number;
};

type StartEntry = StartWindow & {
  variable: BoolVar;
  size: number;
};

type StrictOption = {
  sizes: number[];
  rank: number;
  optionVariable: BoolVar | null;
  sessions: StartEntry[][];
};

type StrictAssignment = {
  assignment: GeneratorAssignment;
  options: StrictOption[];
};

const DEFAULT_TIME_LIMIT_SECONDS = 20;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function isStrictAssignment(assignment: GeneratorAssignment) {
  return assignment.sessionPatterns.length > 0;
}

function flexibleCap(maxConsecutive: number) {
  return Math.max(1, maxConsecutive);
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
  const dayPeriodSets = new Map<number, Set<number>>();
  for (const day of input.days) {
    const periods = [...new Set(day.periods)].sort((a, b) => a - b);
    if (periods.length > 0) {
      dayPeriods.set(day.dayOfWeek, periods);
      dayPeriodSets.set(day.dayOfWeek, new Set(periods));
    }
  }
  if (dayPeriods.size === 0) {
    return {
      status: "INFEASIBLE",
      placements: [],
      message: "Belum ada hari aktif dengan jam pelajaran.",
    };
  }
  const dayRuns = maxRunPerDay(input.days);

  const teacherBusy = new Set<string>();
  const classBusy = new Set<string>();
  for (const item of input.busy) {
    teacherBusy.add(`${item.teacherId}:${item.dayOfWeek}:${item.period}`);
    classBusy.add(`${item.classId}:${item.dayOfWeek}:${item.period}`);
  }

  const model = new CpModel();
  const flexibleEntries: FlexibleEntry[] = [];
  const flexibleByAssignment = new Map<string, FlexibleEntry[]>();
  const strictAssignments: StrictAssignment[] = [];
  const classIds = new Set<string>();

  const classSlotVars = new Map<string, BoolVar[]>();
  const teacherSlotVars = new Map<string, BoolVar[]>();

  function addSlotCoverage(
    assignment: GeneratorAssignment,
    dayOfWeek: number,
    start: number,
    size: number,
    variable: BoolVar,
  ) {
    for (let offset = 0; offset < size; offset += 1) {
      const period = start + offset;
      const classKey = `${assignment.classId}:${dayOfWeek}:${period}`;
      const classList = classSlotVars.get(classKey) ?? [];
      classList.push(variable);
      classSlotVars.set(classKey, classList);

      const teacherKey = `${assignment.teacherId}:${dayOfWeek}:${period}`;
      const teacherList = teacherSlotVars.get(teacherKey) ?? [];
      teacherList.push(variable);
      teacherSlotVars.set(teacherKey, teacherList);
    }
  }

  for (const assignment of input.assignments) {
    const demand = Math.max(
      0,
      assignment.weeklyPeriods - assignment.existingPeriods,
    );
    if (demand <= 0) continue;
    classIds.add(assignment.classId);

    if (!isStrictAssignment(assignment)) {
      const assignmentEntries: FlexibleEntry[] = [];
      for (const [dayOfWeek, periods] of dayPeriods) {
        for (const period of periods) {
          if (
            teacherBusy.has(`${assignment.teacherId}:${dayOfWeek}:${period}`) ||
            classBusy.has(`${assignment.classId}:${dayOfWeek}:${period}`)
          ) {
            continue;
          }
          const variable = model.newBoolVar(
            `x_${assignment.id}_${dayOfWeek}_${period}`,
          );
          const entry: FlexibleEntry = {
            assignment,
            dayOfWeek,
            period,
            variable,
          };
          flexibleEntries.push(entry);
          assignmentEntries.push(entry);
          addSlotCoverage(assignment, dayOfWeek, period, 1, variable);
        }
      }
      flexibleByAssignment.set(assignment.id, assignmentEntries);
      continue;
    }

    const allPatternOptions = resolvePatternsForDemand(
      assignment.sessionPatterns,
      demand,
    );
    const patternOptions = allPatternOptions.filter((pattern) =>
      patternFitsDistinctDays(pattern, dayRuns),
    );
    const options: StrictOption[] = [];
    let optionRank = 0;

    for (const sizes of patternOptions) {
      const sessionWindows: StartWindow[][] = [];
      let feasible = true;
      for (const size of sizes) {
        const windows: StartWindow[] = [];
        for (const [dayOfWeek, periods] of dayPeriods) {
          const periodSet = dayPeriodSets.get(dayOfWeek)!;
          for (const start of periods) {
            let fits = true;
            for (let offset = 0; offset < size; offset += 1) {
              const period = start + offset;
              if (!periodSet.has(period)) {
                fits = false;
                break;
              }
              if (
                teacherBusy.has(
                  `${assignment.teacherId}:${dayOfWeek}:${period}`,
                ) ||
                classBusy.has(
                  `${assignment.classId}:${dayOfWeek}:${period}`,
                )
              ) {
                fits = false;
                break;
              }
            }
            if (fits) windows.push({ dayOfWeek, period: start });
          }
        }
        if (windows.length === 0) {
          feasible = false;
          break;
        }
        sessionWindows.push(windows);
      }

      const rank = optionRank;
      optionRank += 1;
      if (!feasible) continue;

      const needsChoice = patternOptions.length > 1;
      const optionVariable = needsChoice
        ? model.newBoolVar(`o_${assignment.id}_${rank}`)
        : null;
      const sessions: StartEntry[][] = sessionWindows.map(
        (windows, sessionIndex) =>
          windows.map((window) => {
            const variable = model.newBoolVar(
              `s_${assignment.id}_${rank}_${sessionIndex}_${window.dayOfWeek}_${window.period}`,
            );
            return {
              variable,
              dayOfWeek: window.dayOfWeek,
              period: window.period,
              size: sizes[sessionIndex],
            };
          }),
      );

      for (const starts of sessions) {
        if (optionVariable) {
          model.addEquality(
            sum(starts.map((entry) => entry.variable)),
            optionVariable,
          );
        } else {
          model.addExactlyOne(starts.map((entry) => entry.variable));
        }
        for (const startEntry of starts) {
          addSlotCoverage(
            assignment,
            startEntry.dayOfWeek,
            startEntry.period,
            startEntry.size,
            startEntry.variable,
          );
        }
      }

      options.push({ sizes, rank, optionVariable, sessions });
    }

    if (options.length === 0) {
      return {
        status: "INFEASIBLE",
        placements: [],
        message: `Tidak ada pola sesi${
          allPatternOptions.length > 0
            ? ` (${allPatternOptions.map(formatPattern).join(", ")})`
            : ""
        } yang muat di hari berbeda untuk ${assignment.classLabel} · ${assignment.subjectName}.`,
      };
    }

    if (options.length > 1) {
      model.addExactlyOne(
        options
          .map((option) => option.optionVariable)
          .filter((variable): variable is BoolVar => Boolean(variable)),
      );
    }

    // Sesi dari assignment yang sama wajib berada di hari berbeda.
    const startsByDay = new Map<number, BoolVar[]>();
    for (const option of options) {
      for (const session of option.sessions) {
        for (const startEntry of session) {
          const list = startsByDay.get(startEntry.dayOfWeek) ?? [];
          list.push(startEntry.variable);
          startsByDay.set(startEntry.dayOfWeek, list);
        }
      }
    }
    for (const vars of startsByDay.values()) {
      if (vars.length > 1) {
        model.addLinearConstraint(sum(vars), 0, 1);
      }
    }

    strictAssignments.push({ assignment, options });
  }

  if (classSlotVars.size === 0 && flexibleEntries.length === 0) {
    return {
      status: "INFEASIBLE",
      placements: [],
      message: "Tidak ada slot yang dapat ditempati untuk konfigurasi ini.",
    };
  }

  // Preferensi ringan: opsi pola berurutan lebih awal. Tidak membuat variabel
  // penalti per sesi agar model tetap cepat.
  const patternPenaltyVars: BoolVar[] = [];
  const patternPenaltyWeights: number[] = [];
  for (const strict of strictAssignments) {
    for (const option of strict.options) {
      if (option.rank > 0 && option.optionVariable) {
        patternPenaltyVars.push(option.optionVariable);
        patternPenaltyWeights.push(option.rank * 200);
      }
    }
  }
  if (patternPenaltyVars.length > 0) {
    model.minimize(weightedSum(patternPenaltyVars, patternPenaltyWeights));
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
      const candidates = classSlotVars.get(key) ?? [];
      if (candidates.length === 0) {
        impossible = true;
        break;
      }
      model.addExactlyOne(candidates);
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

  for (const list of teacherSlotVars.values()) {
    if (list.length > 1) model.addAtMostOne(list);
  }

  for (const assignment of input.assignments) {
    const demand = Math.max(
      0,
      assignment.weeklyPeriods - assignment.existingPeriods,
    );
    if (demand <= 0 || isStrictAssignment(assignment)) continue;
    const assignmentVars = flexibleByAssignment.get(assignment.id) ?? [];
    if (assignmentVars.length < demand) {
      return {
        status: "INFEASIBLE",
        placements: [],
        message: `Tidak cukup slot untuk ${assignment.classLabel} · ${assignment.subjectName}.`,
      };
    }
    model.addLinearConstraint(
      sum(assignmentVars.map((entry) => entry.variable)),
      demand,
      demand,
    );

    const cap = flexibleCap(input.maxConsecutive);
    const periodsByDay = new Map<number, Map<number, BoolVar>>();
    for (const entry of assignmentVars) {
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
  for (const entry of flexibleEntries) {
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
      stopAfterFirstSolution: patternPenaltyVars.length === 0,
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

  if (
    !result.hasSolution ||
    (mappedStatus !== "OPTIMAL" && mappedStatus !== "FEASIBLE")
  ) {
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
  for (const entry of flexibleEntries) {
    if (result.booleanValue(entry.variable)) {
      placements.push({
        assignment: entry.assignment,
        dayOfWeek: entry.dayOfWeek,
        period: entry.period,
      });
    }
  }

  const selectedPatterns: GeneratorSelectedPattern[] = [];
  for (const strict of strictAssignments) {
    const chosenOption =
      strict.options.length === 1
        ? strict.options[0]
        : strict.options.find(
            (option) =>
              option.optionVariable &&
              result.booleanValue(option.optionVariable),
          );
    if (!chosenOption) continue;
    selectedPatterns.push({
      assignmentId: strict.assignment.id,
      sizes: chosenOption.sizes,
    });
    for (const session of chosenOption.sessions) {
      for (const startEntry of session) {
        if (!result.booleanValue(startEntry.variable)) continue;
        for (let offset = 0; offset < startEntry.size; offset += 1) {
          placements.push({
            assignment: strict.assignment,
            dayOfWeek: startEntry.dayOfWeek,
            period: startEntry.period + offset,
          });
        }
      }
    }
  }

  return {
    status: mappedStatus,
    placements,
    selectedPatterns,
    wallTimeSeconds,
  };
}
