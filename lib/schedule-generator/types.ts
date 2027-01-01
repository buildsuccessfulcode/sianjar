export type GeneratorAssignment = {
  id: string;
  classId: string;
  classLabel: string;
  subjectId: string;
  subjectName: string;
  teacherId: string;
  teacherName: string;
  weeklyPeriods: number;
  /** Opsi pola sesi. Satu elemen = override manual; kosong = fleksibel. */
  sessionPatterns: number[][];
  existingPeriods: number;
};

export type GeneratorDay = {
  dayOfWeek: number;
  periods: number[];
};

export type GeneratorBusy = {
  teacherId: string;
  classId: string;
  dayOfWeek: number;
  period: number;
};

export type GeneratorInput = {
  assignments: GeneratorAssignment[];
  days: GeneratorDay[];
  busy: GeneratorBusy[];
  maxConsecutive: number;
  restarts?: number;
  seed?: number;
  timeLimitSeconds?: number;
};

export type GeneratorSolverStatus =
  | "HEURISTIC"
  | "OPTIMAL"
  | "FEASIBLE"
  | "INFEASIBLE"
  | "UNKNOWN"
  | "ERROR";

export type GeneratorSolverInfo = {
  status: GeneratorSolverStatus;
  wallTimeSeconds?: number;
  message?: string;
};

export type GeneratorBlock = {
  classId: string;
  subjectId: string;
  teacherId: string;
  dayOfWeek: number;
  periodStart: number;
  periodEnd: number;
};

export type GeneratorUnscheduled = {
  assignmentId: string;
  classId: string;
  classLabel: string;
  subjectId: string;
  subjectName: string;
  teacherId: string;
  teacherName: string;
  reason: string;
};

export type GeneratorStats = {
  requiredPeriods: number;
  placedPeriods: number;
  unscheduledPeriods: number;
  blocks: number;
  classes: number;
  teachers: number;
};

export type GeneratorSelectedPattern = {
  assignmentId: string;
  sizes: number[];
};

export type GeneratorResult = {
  schedules: GeneratorBlock[];
  unscheduled: GeneratorUnscheduled[];
  stats: GeneratorStats;
  selectedPatterns: GeneratorSelectedPattern[];
  solver?: GeneratorSolverInfo;
};
