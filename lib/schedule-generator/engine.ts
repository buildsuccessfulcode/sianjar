import {
  largestPatternSize,
  maxRunPerDay,
  patternFitsDistinctDays,
  resolvePatternsForDemand,
} from "./patterns";
import type {
  GeneratorAssignment,
  GeneratorBlock,
  GeneratorInput,
  GeneratorResult,
  GeneratorSelectedPattern,
  GeneratorUnscheduled,
} from "./types";

type Placement = {
  assignment: GeneratorAssignment;
  dayOfWeek: number;
  period: number;
};

type BlockUnit = {
  assignment: GeneratorAssignment;
  key: number;
  size: number;
};

type PlacedBlock = {
  unit: BlockUnit;
  dayOfWeek: number;
  start: number;
  end: number;
  cost: number;
};

type AttemptResult = {
  placements: Placement[];
  penalty: number;
  placed: number;
  selectedPatterns: GeneratorSelectedPattern[];
};

const MAX_EJECT = 3;

function createRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], random: () => number) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

function gapPenalty(set: Set<number>) {
  if (set.size === 0) return 0;
  const values = [...set];
  const min = Math.min(...values);
  const max = Math.max(...values);
  return Math.max(0, max - min + 1 - set.size);
}

function hasSessionList(assignment: GeneratorAssignment) {
  return assignment.sessionPatterns.length > 0;
}

function capFor(
  assignment: GeneratorAssignment,
  maxConsecutive: number,
) {
  if (assignment.sessionPatterns.length > 0) {
    return Math.max(
      ...assignment.sessionPatterns.map((pattern) =>
        largestPatternSize(pattern),
      ),
    );
  }
  return Math.max(1, maxConsecutive);
}

function countCandidates(
  unit: BlockUnit,
  dayPeriods: Map<number, number[]>,
  daySets: Map<number, Set<number>>,
) {
  let total = 0;
  for (const [day, periods] of dayPeriods) {
    const set = daySets.get(day)!;
    for (const start of periods) {
      let fits = true;
      for (let offset = 0; offset < unit.size; offset += 1) {
        if (!set.has(start + offset)) {
          fits = false;
          break;
        }
      }
      if (fits) total += 1;
    }
  }
  return total;
}

function runAttempt(
  units: BlockUnit[],
  selectedPatterns: GeneratorSelectedPattern[],
  dayPeriods: Map<number, number[]>,
  daySets: Map<number, Set<number>>,
  input: GeneratorInput,
  random: () => number,
): AttemptResult {
  const fixedClassBusy = new Set<string>();
  const fixedTeacherBusy = new Set<string>();
  const classBusy = new Set<string>();
  const teacherBusy = new Set<string>();
  const subjectDayPeriods = new Map<string, Set<number>>();
  const teacherDayPeriods = new Map<string, Set<number>>();
  const classDayLoad = new Map<string, number>();

  function teacherSet(teacherId: string, day: number) {
    const key = `${teacherId}:${day}`;
    let set = teacherDayPeriods.get(key);
    if (!set) {
      set = new Set();
      teacherDayPeriods.set(key, set);
    }
    return set;
  }

  for (const item of input.busy) {
    fixedClassBusy.add(`${item.classId}:${item.dayOfWeek}:${item.period}`);
    fixedTeacherBusy.add(`${item.teacherId}:${item.dayOfWeek}:${item.period}`);
    classBusy.add(`${item.classId}:${item.dayOfWeek}:${item.period}`);
    teacherBusy.add(`${item.teacherId}:${item.dayOfWeek}:${item.period}`);
    teacherSet(item.teacherId, item.dayOfWeek).add(item.period);
  }

  function subjectSet(assignment: GeneratorAssignment, day: number) {
    const key = `${assignment.classId}:${assignment.subjectId}:${day}`;
    let set = subjectDayPeriods.get(key);
    if (!set) {
      set = new Set();
      subjectDayPeriods.set(key, set);
    }
    return set;
  }

  function contiguous(day: number, start: number, size: number) {
    const set = daySets.get(day);
    if (!set) return false;
    for (let offset = 0; offset < size; offset += 1) {
      if (!set.has(start + offset)) return false;
    }
    return true;
  }

  function isFixedOverlap(
    assignment: GeneratorAssignment,
    day: number,
    start: number,
    end: number,
  ) {
    for (let period = start; period <= end; period += 1) {
      if (
        fixedClassBusy.has(`${assignment.classId}:${day}:${period}`) ||
        fixedTeacherBusy.has(`${assignment.teacherId}:${day}:${period}`)
      ) {
        return true;
      }
    }
    return false;
  }

  function isFree(
    assignment: GeneratorAssignment,
    day: number,
    start: number,
    end: number,
  ) {
    for (let period = start; period <= end; period += 1) {
      if (
        classBusy.has(`${assignment.classId}:${day}:${period}`) ||
        teacherBusy.has(`${assignment.teacherId}:${day}:${period}`)
      ) {
        return false;
      }
    }
    return true;
  }

  function capOk(
    assignment: GeneratorAssignment,
    day: number,
    start: number,
    end: number,
  ) {
    if (hasSessionList(assignment)) return true;
    const set = subjectSet(assignment, day);
    const members = (period: number) =>
      (period >= start && period <= end) || set.has(period);
    let runStart = start;
    let runEnd = end;
    while (members(runStart - 1)) runStart -= 1;
    while (members(runEnd + 1)) runEnd += 1;
    return runEnd - runStart + 1 <= capFor(assignment, input.maxConsecutive);
  }

  function candidateCost(
    assignment: GeneratorAssignment,
    day: number,
    start: number,
    end: number,
  ) {
    const set = subjectSet(assignment, day);
    const tSet = teacherSet(assignment.teacherId, day);
    const sameDay = set.size;
    const gap = gapPenalty(tSet);
    const load = classDayLoad.get(`${assignment.classId}:${day}`) ?? 0;
    const strict = hasSessionList(assignment);
    let cost = sameDay * 8 + gap * 3 + load * 0.75 + random() * 1.5;
    if (strict) {
      if (sameDay > 0) cost += 1000;
      if (set.has(start - 1) || set.has(end + 1)) cost += 50;
    } else if (set.has(start - 1) || set.has(end + 1)) {
      cost -= 2;
    }
    if (tSet.has(start - 1) || tSet.has(end + 1)) cost -= 1;
    return cost;
  }

  const placedMap = new Map<number, PlacedBlock>();
  const classDayBlocks = new Map<string, PlacedBlock[]>();
  const teacherDayBlocks = new Map<string, PlacedBlock[]>();

  function indexBlock(block: PlacedBlock) {
    const assignment = block.unit.assignment;
    const classKey = `${assignment.classId}:${block.dayOfWeek}`;
    const teacherKey = `${assignment.teacherId}:${block.dayOfWeek}`;
    const byClass = classDayBlocks.get(classKey) ?? [];
    byClass.push(block);
    classDayBlocks.set(classKey, byClass);
    const byTeacher = teacherDayBlocks.get(teacherKey) ?? [];
    byTeacher.push(block);
    teacherDayBlocks.set(teacherKey, byTeacher);
  }

  function unindexBlock(block: PlacedBlock) {
    const assignment = block.unit.assignment;
    const classKey = `${assignment.classId}:${block.dayOfWeek}`;
    const teacherKey = `${assignment.teacherId}:${block.dayOfWeek}`;
    classDayBlocks.set(
      classKey,
      (classDayBlocks.get(classKey) ?? []).filter(
        (item) => item.unit.key !== block.unit.key,
      ),
    );
    teacherDayBlocks.set(
      teacherKey,
      (teacherDayBlocks.get(teacherKey) ?? []).filter(
        (item) => item.unit.key !== block.unit.key,
      ),
    );
  }

  function placeBlock(unit: BlockUnit, day: number, start: number, cost: number) {
    const assignment = unit.assignment;
    const end = start + unit.size - 1;
    for (let period = start; period <= end; period += 1) {
      classBusy.add(`${assignment.classId}:${day}:${period}`);
      teacherBusy.add(`${assignment.teacherId}:${day}:${period}`);
      subjectSet(assignment, day).add(period);
      teacherSet(assignment.teacherId, day).add(period);
    }
    const classKey = `${assignment.classId}:${day}`;
    classDayLoad.set(classKey, (classDayLoad.get(classKey) ?? 0) + unit.size);
    const block: PlacedBlock = {
      unit,
      dayOfWeek: day,
      start,
      end,
      cost,
    };
    placedMap.set(unit.key, block);
    indexBlock(block);
  }

  function removeBlock(block: PlacedBlock) {
    const assignment = block.unit.assignment;
    for (let period = block.start; period <= block.end; period += 1) {
      classBusy.delete(`${assignment.classId}:${block.dayOfWeek}:${period}`);
      teacherBusy.delete(`${assignment.teacherId}:${block.dayOfWeek}:${period}`);
      subjectSet(assignment, block.dayOfWeek).delete(period);
      teacherSet(assignment.teacherId, block.dayOfWeek).delete(period);
    }
    const classKey = `${assignment.classId}:${block.dayOfWeek}`;
    classDayLoad.set(
      classKey,
      Math.max(0, (classDayLoad.get(classKey) ?? 0) - block.unit.size),
    );
    placedMap.delete(block.unit.key);
    unindexBlock(block);
  }

  function findBest(unit: BlockUnit) {
    const assignment = unit.assignment;
    let best: { day: number; start: number; cost: number } | null = null;
    for (const [day, periods] of dayPeriods) {
      if (
        hasSessionList(assignment) &&
        subjectSet(assignment, day).size > 0
      ) {
        continue;
      }
      for (const start of periods) {
        if (!contiguous(day, start, unit.size)) continue;
        const end = start + unit.size - 1;
        if (!isFree(assignment, day, start, end)) continue;
        if (!capOk(assignment, day, start, end)) continue;
        const cost = candidateCost(assignment, day, start, end);
        if (!best || cost < best.cost) best = { day, start, cost };
      }
    }
    return best;
  }

  function tryEjectPlace(unit: BlockUnit): BlockUnit[] | null {
    const assignment = unit.assignment;
    const candidates: {
      day: number;
      start: number;
      end: number;
      conflicts: PlacedBlock[];
      cost: number;
    }[] = [];

    for (const [day, periods] of dayPeriods) {
      if (
        hasSessionList(assignment) &&
        subjectSet(assignment, day).size > 0
      ) {
        continue;
      }
      for (const start of periods) {
        if (!contiguous(day, start, unit.size)) continue;
        const end = start + unit.size - 1;
        if (isFixedOverlap(assignment, day, start, end)) continue;
        const conflicts: PlacedBlock[] = [];
        const seen = new Set<number>();
        const consider = (block: PlacedBlock) => {
          if (block.unit.key === unit.key) return;
          if (seen.has(block.unit.key)) return;
          if (block.start > end || block.end < start) return;
          seen.add(block.unit.key);
          conflicts.push(block);
        };
        for (const block of
          classDayBlocks.get(`${assignment.classId}:${day}`) ?? []) {
          consider(block);
        }
        for (const block of
          teacherDayBlocks.get(`${assignment.teacherId}:${day}`) ?? []) {
          consider(block);
        }
        if (conflicts.length > MAX_EJECT) continue;
        candidates.push({
          day,
          start,
          end,
          conflicts,
          cost: candidateCost(assignment, day, start, end),
        });
      }
    }

    candidates.sort(
      (a, b) => a.conflicts.length - b.conflicts.length || a.cost - b.cost,
    );

    for (const candidate of candidates.slice(0, 80)) {
      for (const block of candidate.conflicts) removeBlock(block);
      if (
        isFree(assignment, candidate.day, candidate.start, candidate.end) &&
        capOk(assignment, candidate.day, candidate.start, candidate.end)
      ) {
        placeBlock(unit, candidate.day, candidate.start, candidate.cost);
        return candidate.conflicts.map((block) => block.unit);
      }
      for (const block of candidate.conflicts) {
        placeBlock(block.unit, block.dayOfWeek, block.start, block.cost);
      }
    }

    return null;
  }

  const shuffled = shuffle(units, random);
  const ordered = shuffled
    .map((unit) => ({ unit, candidates: countCandidates(unit, dayPeriods, daySets) }))
    .sort(
      (a, b) =>
        b.unit.size - a.unit.size || a.candidates - b.candidates,
    )
    .map((entry) => entry.unit);

  const retry: BlockUnit[] = [];
  for (const unit of ordered) {
    const best = findBest(unit);
    if (best) placeBlock(unit, best.day, best.start, best.cost);
    else retry.push(unit);
  }

  let budget = Math.max(50, units.length * (MAX_EJECT + 2));
  while (retry.length > 0 && budget > 0) {
    budget -= 1;
    const unit = retry.shift()!;
    if (placedMap.has(unit.key)) continue;
    const removed = tryEjectPlace(unit);
    if (removed && removed.length > 0) {
      retry.push(...removed);
    }
  }

  // Fill sisa demand satu JP demi satu JP hanya untuk mapel fleksibel.
  // Mapel dengan JP per pertemuan (strict) tidak boleh dipecah; sisa yang
  // gagal ditempatkan diserahkan ke CP-SAT.
  const pending = new Map<
    string,
    { assignment: GeneratorAssignment; count: number }
  >();
  for (const unit of units) {
    if (placedMap.has(unit.key)) continue;
    if (hasSessionList(unit.assignment)) {
      continue;
    }
    const entry = pending.get(unit.assignment.id);
    if (entry) entry.count += unit.size;
    else pending.set(unit.assignment.id, { assignment: unit.assignment, count: unit.size });
  }

  let fillKey = units.reduce((max, unit) => Math.max(max, unit.key), 0);
  let progressed = true;
  while (progressed) {
    progressed = false;
    for (const entry of pending.values()) {
      if (entry.count <= 0) continue;
      const unit: BlockUnit = {
        assignment: entry.assignment,
        key: (fillKey += 1),
        size: 1,
      };
      const best = findBest(unit);
      if (!best) continue;
      placeBlock(unit, best.day, best.start, best.cost);
      entry.count -= 1;
      progressed = true;
    }
  }

  const placements: Placement[] = [];
  let penalty = 0;
  let placed = 0;
  for (const block of placedMap.values()) {
    const assignment = block.unit.assignment;
    for (let period = block.start; period <= block.end; period += 1) {
      placements.push({ assignment, dayOfWeek: block.dayOfWeek, period });
    }
    penalty += block.cost;
    placed += block.unit.size;
  }

  return { placements, penalty, placed, selectedPatterns };
}

function toBlocks(placements: Placement[]): GeneratorBlock[] {
  const groups = new Map<string, { placement: Placement; periods: number[] }>();
  for (const placement of placements) {
    const key = `${placement.assignment.id}:${placement.dayOfWeek}`;
    const group = groups.get(key);
    if (group) group.periods.push(placement.period);
    else groups.set(key, { placement, periods: [placement.period] });
  }

  const blocks: GeneratorBlock[] = [];
  for (const { placement, periods } of groups.values()) {
    const sorted = [...periods].sort((a, b) => a - b);
    let start = sorted[0];
    let previous = sorted[0];
    for (let index = 1; index <= sorted.length; index += 1) {
      const current = sorted[index];
      if (current === previous + 1) {
        previous = current;
        continue;
      }
      blocks.push({
        classId: placement.assignment.classId,
        subjectId: placement.assignment.subjectId,
        teacherId: placement.assignment.teacherId,
        dayOfWeek: placement.dayOfWeek,
        periodStart: start,
        periodEnd: previous,
      });
      start = current;
      previous = current;
    }
  }

  return blocks.sort(
    (a, b) =>
      a.dayOfWeek - b.dayOfWeek ||
      a.periodStart - b.periodStart ||
      a.classId.localeCompare(b.classId),
  );
}

function generateHeuristic(input: GeneratorInput): GeneratorResult {
  const dayPeriods = new Map<number, number[]>();
  const daySets = new Map<number, Set<number>>();
  for (const day of input.days) {
    const periods = [...day.periods].sort((a, b) => a - b);
    dayPeriods.set(day.dayOfWeek, periods);
    daySets.set(day.dayOfWeek, new Set(periods));
  }

  const demandByAssignment = new Map<string, number>();
  for (const assignment of input.assignments) {
    demandByAssignment.set(
      assignment.id,
      Math.max(0, assignment.weeklyPeriods - assignment.existingPeriods),
    );
  }
  const dayRuns = maxRunPerDay(input.days);

  const restarts = Math.max(1, input.restarts ?? 24);
  const baseSeed = input.seed ?? Math.floor(Math.random() * 1_000_000_000);
  let best: AttemptResult | null = null;

  function buildAttemptUnits(
    random: () => number,
    preferFirstPattern: boolean,
  ) {
    let key = 0;
    const units: BlockUnit[] = [];
    const selectedPatterns: GeneratorSelectedPattern[] = [];

    for (const assignment of input.assignments) {
      const demand = demandByAssignment.get(assignment.id) ?? 0;
      if (demand <= 0) continue;

      if (hasSessionList(assignment)) {
        const patterns = resolvePatternsForDemand(
          assignment.sessionPatterns,
          demand,
        ).filter((pattern) =>
          patternFitsDistinctDays(pattern, dayRuns),
        );
        if (patterns.length === 0) continue;
        const roll = random();
        const index = preferFirstPattern
          ? 0
          : Math.min(
              patterns.length - 1,
              Math.floor(roll * roll * patterns.length),
            );
        const sizes = patterns[index];
        selectedPatterns.push({ assignmentId: assignment.id, sizes });
        for (const size of sizes) {
          units.push({ assignment, key: (key += 1), size });
        }
        continue;
      }

      const target = capFor(assignment, input.maxConsecutive);
      let remaining = demand;
      while (remaining > 0) {
        const size = Math.min(target, remaining);
        units.push({ assignment, key: (key += 1), size });
        remaining -= size;
      }
    }

    return { units, selectedPatterns };
  }

  if (dayPeriods.size > 0) {
    for (let attempt = 0; attempt < restarts; attempt += 1) {
      const random = createRandom(baseSeed + attempt * 7919);
      const prepared = buildAttemptUnits(random, attempt === 0);
      const result = runAttempt(
        prepared.units,
        prepared.selectedPatterns,
        dayPeriods,
        daySets,
        input,
        random,
      );
      if (
        !best ||
        result.placed > best.placed ||
        (result.placed === best.placed && result.penalty < best.penalty)
      ) {
        best = result;
      }
    }
  }

  const schedules = best ? toBlocks(best.placements) : [];
  const placedById = new Map<string, number>();
  if (best) {
    for (const placement of best.placements) {
      placedById.set(
        placement.assignment.id,
        (placedById.get(placement.assignment.id) ?? 0) + 1,
      );
    }
  }

  const unscheduled: GeneratorUnscheduled[] = [];
  let requiredPeriods = 0;
  let placedPeriods = 0;
  for (const assignment of input.assignments) {
    const demand = demandByAssignment.get(assignment.id) ?? 0;
    requiredPeriods += demand;
    const placed = placedById.get(assignment.id) ?? 0;
    placedPeriods += placed;
    const missing = demand - placed;
    if (missing > 0) {
      unscheduled.push({
        assignmentId: assignment.id,
        classId: assignment.classId,
        classLabel: assignment.classLabel,
        subjectId: assignment.subjectId,
        subjectName: assignment.subjectName,
        teacherId: assignment.teacherId,
        teacherName: assignment.teacherName,
        reason:
          dayPeriods.size === 0
            ? "Belum ada hari aktif dengan jam pelajaran."
            : `Tidak ada slot tersisa yang memenuhi batas bentrok dan ukuran pertemuan (${missing} JP).`,
      });
    }
  }

  const classes = new Set(input.assignments.map((item) => item.classId));
  const teachers = new Set(input.assignments.map((item) => item.teacherId));

  return {
    schedules,
    unscheduled,
    stats: {
      requiredPeriods,
      placedPeriods,
      unscheduledPeriods: requiredPeriods - placedPeriods,
      blocks: schedules.length,
      classes: classes.size,
      teachers: teachers.size,
    },
    selectedPatterns: best?.selectedPatterns ?? [],
  };
}

function buildHintPlacements(
  input: GeneratorInput,
  blocks: GeneratorBlock[],
): { assignmentId: string; dayOfWeek: number; period: number }[] {
  const assignmentIdByKey = new Map<string, string>();
  for (const assignment of input.assignments) {
    assignmentIdByKey.set(
      `${assignment.classId}:${assignment.subjectId}:${assignment.teacherId}`,
      assignment.id,
    );
  }
  const hints: { assignmentId: string; dayOfWeek: number; period: number }[] =
    [];
  for (const block of blocks) {
    const assignmentId = assignmentIdByKey.get(
      `${block.classId}:${block.subjectId}:${block.teacherId}`,
    );
    if (!assignmentId) continue;
    for (
      let period = block.periodStart;
      period <= block.periodEnd;
      period += 1
    ) {
      hints.push({ assignmentId, dayOfWeek: block.dayOfWeek, period });
    }
  }
  return hints;
}

export async function generateSchedule(
  input: GeneratorInput,
): Promise<GeneratorResult> {
  const heuristic = generateHeuristic(input);
  if (heuristic.stats.unscheduledPeriods === 0) {
    return {
      ...heuristic,
      solver: { status: "HEURISTIC", wallTimeSeconds: 0 },
    };
  }

  const requiredPeriods = input.assignments.reduce(
    (total, assignment) =>
      total +
      Math.max(0, assignment.weeklyPeriods - assignment.existingPeriods),
    0,
  );

  try {
    const { solveWithCpSat } = await import("./cp-sat");
    const outcome = await solveWithCpSat(
      input,
      buildHintPlacements(input, heuristic.schedules),
    );
    const full =
      (outcome.status === "OPTIMAL" || outcome.status === "FEASIBLE") &&
      outcome.placements.length > 0;

    if (full) {
      const schedules = toBlocks(outcome.placements);
      const placedPeriods = outcome.placements.length;
      if (placedPeriods === requiredPeriods) {
        const classes = new Set(
          input.assignments.map((assignment) => assignment.classId),
        );
        const teachers = new Set(
          input.assignments.map((assignment) => assignment.teacherId),
        );
        return {
          schedules,
          unscheduled: [],
          stats: {
            requiredPeriods,
            placedPeriods,
            unscheduledPeriods: 0,
            blocks: schedules.length,
            classes: classes.size,
            teachers: teachers.size,
          },
          selectedPatterns: outcome.selectedPatterns ?? [],
          solver: {
            status: outcome.status,
            wallTimeSeconds: outcome.wallTimeSeconds,
          },
        };
      }
    }

    let solverMessage = outcome.message;
    const hasStrictSessions = input.assignments.some((assignment) =>
      hasSessionList(assignment),
    );
    const genericInfeasible =
      !outcome.message || outcome.message.startsWith("Konfigurasi tidak feasible");
    if (
      outcome.status === "INFEASIBLE" &&
      hasStrictSessions &&
      genericInfeasible
    ) {
      try {
        const relaxedInput: GeneratorInput = {
          ...input,
          assignments: input.assignments.map((assignment) => ({
            ...assignment,
            sessionPatterns: [],
          })),
          timeLimitSeconds: Math.min(input.timeLimitSeconds ?? 20, 10),
        };
        const relaxed = await solveWithCpSat(
          relaxedInput,
          buildHintPlacements(input, heuristic.schedules),
        );
        const relaxedFull =
          (relaxed.status === "OPTIMAL" || relaxed.status === "FEASIBLE") &&
          relaxed.placements.length === requiredPeriods;
        if (relaxedFull) {
          solverMessage =
            "Konfigurasi dasar dapat dijadwalkan jika sesi dipecah fleksibel; penyebab tidak feasible adalah aturan pola sesi.";
        } else if (relaxed.status === "INFEASIBLE") {
          solverMessage =
            "Konfigurasi dasar tetap tidak feasible meski sesi dibuat fleksibel; periksa beban guru, guru–mapel, atau bentrok jadwal.";
        } else if (relaxed.status === "UNKNOWN") {
          solverMessage =
            "Pemeriksaan relaksasi sesi melewati batas waktu; coba naikkan batas waktu solver.";
        } else if (relaxed.message) {
          solverMessage = relaxed.message;
        }
      } catch {
        // Diagnostik relaksasi bersifat opsional.
      }
    }

    return {
      ...heuristic,
      solver: {
        status: outcome.status,
        wallTimeSeconds: outcome.wallTimeSeconds,
        message: solverMessage,
      },
    };
  } catch (error) {
    return {
      ...heuristic,
      solver: {
        status: "ERROR",
        message:
          error instanceof Error
            ? error.message
            : "Solver CP-SAT gagal dijalankan.",
      },
    };
  }
}
