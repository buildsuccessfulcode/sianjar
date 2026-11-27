import type {
  GeneratorAssignment,
  GeneratorBlock,
  GeneratorInput,
  GeneratorResult,
  GeneratorUnscheduled,
} from "./types";

type Slot = { dayOfWeek: number; period: number };

type Unit = {
  assignment: GeneratorAssignment;
  key: number;
};

type Placement = {
  assignment: GeneratorAssignment;
  dayOfWeek: number;
  period: number;
};

type AttemptResult = {
  placements: Placement[];
  unscheduledCounts: Map<string, number>;
  penalty: number;
  placed: number;
};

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

function runAttempt(
  slots: Slot[],
  units: Unit[],
  input: GeneratorInput,
  random: () => number,
): AttemptResult {
  const teacherBusy = new Set<string>();
  const classBusy = new Set<string>();
  for (const item of input.busy) {
    teacherBusy.add(`${item.teacherId}:${item.dayOfWeek}:${item.period}`);
    classBusy.add(`${item.classId}:${item.dayOfWeek}:${item.period}`);
  }

  const assignedByClassSubject = new Map<string, Map<number, Set<number>>>();
  const subjectDayCount = new Map<string, number>();
  const teacherDayPeriods = new Map<string, Set<number>>();

  function classSubjectDaySet(
    classId: string,
    subjectId: string,
    day: number,
  ) {
    const key = `${classId}:${subjectId}`;
    let byDay = assignedByClassSubject.get(key);
    if (!byDay) {
      byDay = new Map();
      assignedByClassSubject.set(key, byDay);
    }
    let set = byDay.get(day);
    if (!set) {
      set = new Set();
      byDay.set(day, set);
    }
    return set;
  }

  function teacherDaySet(teacherId: string, day: number) {
    const key = `${teacherId}:${day}`;
    let set = teacherDayPeriods.get(key);
    if (!set) {
      set = new Set();
      teacherDayPeriods.set(key, set);
    }
    return set;
  }

  function consecutiveRun(set: Set<number>, period: number) {
    let run = 1;
    let cursor = period - 1;
    while (set.has(cursor)) {
      run += 1;
      cursor -= 1;
    }
    cursor = period + 1;
    while (set.has(cursor)) {
      run += 1;
      cursor += 1;
    }
    return run;
  }

  function gapPenalty(set: Set<number>) {
    if (set.size === 0) return 0;
    const values = [...set];
    const min = Math.min(...values);
    const max = Math.max(...values);
    return Math.max(0, max - min + 1 - set.size);
  }

  const placements: Placement[] = [];
  const unscheduledCounts = new Map<string, number>();
  let penalty = 0;

  for (const unit of units) {
    const assignment = unit.assignment;
    const dayOrder = shuffle(slots, random);
    let best:
      | { slot: Slot; cost: number; run: number }
      | null = null;

    for (const slot of dayOrder) {
      const classKey = `${assignment.classId}:${slot.dayOfWeek}:${slot.period}`;
      const teacherKey = `${assignment.teacherId}:${slot.dayOfWeek}:${slot.period}`;
      if (classBusy.has(classKey) || teacherBusy.has(teacherKey)) continue;

      const daySet = classSubjectDaySet(
        assignment.classId,
        assignment.subjectId,
        slot.dayOfWeek,
      );
      const run = consecutiveRun(daySet, slot.period);
      if (run > input.maxConsecutive) continue;

      const subjectKey = `${assignment.classId}:${slot.dayOfWeek}:${assignment.subjectId}`;
      const sameDay = subjectDayCount.get(subjectKey) ?? 0;
      const teacherSet = teacherDaySet(assignment.teacherId, slot.dayOfWeek);
      const gap = gapPenalty(teacherSet);

      let cost = sameDay * 8 + gap * 3 + random() * 1.5;
      if (daySet.has(slot.period - 1) || daySet.has(slot.period + 1)) {
        cost -= 2;
      }
      if (teacherSet.has(slot.period - 1) || teacherSet.has(slot.period + 1)) {
        cost -= 1;
      }

      if (!best || cost < best.cost) {
        best = { slot, cost, run };
      }
    }

    if (!best) {
      unscheduledCounts.set(
        assignment.id,
        (unscheduledCounts.get(assignment.id) ?? 0) + 1,
      );
      continue;
    }

    const { slot, cost } = best;
    classBusy.add(`${assignment.classId}:${slot.dayOfWeek}:${slot.period}`);
    teacherBusy.add(
      `${assignment.teacherId}:${slot.dayOfWeek}:${slot.period}`,
    );
    classSubjectDaySet(
      assignment.classId,
      assignment.subjectId,
      slot.dayOfWeek,
    ).add(slot.period);
    teacherDaySet(assignment.teacherId, slot.dayOfWeek).add(slot.period);
    const subjectKey = `${assignment.classId}:${slot.dayOfWeek}:${assignment.subjectId}`;
    subjectDayCount.set(subjectKey, (subjectDayCount.get(subjectKey) ?? 0) + 1);
    penalty += cost;
    placements.push({
      assignment,
      dayOfWeek: slot.dayOfWeek,
      period: slot.period,
    });
  }

  return {
    placements,
    unscheduledCounts,
    penalty,
    placed: placements.length,
  };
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

export function generateSchedule(input: GeneratorInput): GeneratorResult {
  const slots: Slot[] = [];
  for (const day of input.days) {
    for (const period of [...day.periods].sort((a, b) => a - b)) {
      slots.push({ dayOfWeek: day.dayOfWeek, period });
    }
  }

  const units: Unit[] = [];
  const demandByAssignment = new Map<string, number>();
  let key = 0;
  for (const assignment of input.assignments) {
    const demand = Math.max(
      0,
      assignment.weeklyPeriods - assignment.existingPeriods,
    );
    demandByAssignment.set(assignment.id, demand);
    for (let index = 0; index < demand; index += 1) {
      units.push({ assignment, key: key += 1 });
    }
  }

  const restarts = Math.max(1, input.restarts ?? 24);
  const baseSeed = input.seed ?? Math.floor(Math.random() * 1_000_000_000);
  let best: AttemptResult | null = null;

  if (slots.length > 0) {
    for (let attempt = 0; attempt < restarts; attempt += 1) {
      const random = createRandom(baseSeed + attempt * 7919);
      const ordered = shuffle(units, random);
      const result = runAttempt(slots, ordered, input, random);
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
          slots.length === 0
            ? "Belum ada hari aktif dengan jam pelajaran."
            : `Tidak ada slot tersisa yang memenuhi batas bentrok dan JP berurutan (${missing} JP).`,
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
  };
}
