import { pgEnum } from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["ADMIN", "GURU", "WAKA_KURIKULUM"]);

export const semesterNameEnum = pgEnum("semester_name", ["GANJIL", "GENAP"]);

export const timeSlotKindEnum = pgEnum("time_slot_kind", [
  "LESSON",
  "BREAK",
  "PRAYER",
]);

export const genderEnum = pgEnum("gender", ["L", "P"]);

export const attendanceStatusEnum = pgEnum("attendance_status", [
  "SAKIT",
  "IZIN",
  "ALPA",
  "DISPENSASI",
]);

export const enrollmentStatusEnum = pgEnum("enrollment_status", [
  "ACTIVE",
  "COMPLETED",
  "GRADUATED",
  "TRANSFERRED",
  "DROPPED_OUT",
]);

export const promotionActionEnum = pgEnum("promotion_action", [
  "PROMOTE",
  "RETAIN",
  "GRADUATE",
  "TRANSFERRED",
  "DROPPED_OUT",
]);

export const promotionBatchStatusEnum = pgEnum("promotion_batch_status", [
  "DRAFT",
  "COMMITTED",
  "CANCELLED",
]);

export const scheduleRunStatusEnum = pgEnum("schedule_run_status", [
  "DRAFT",
  "COMMITTED",
  "CANCELLED",
]);

export const calendarEventKindEnum = pgEnum("calendar_event_kind", [
  "HOLIDAY",
  "EXAM",
  "EVENT",
  "OTHER",
]);

export const assessmentModeEnum = pgEnum("assessment_mode", [
  "FORMATIF",
  "SUMATIF",
]);

export const assessmentStatusEnum = pgEnum("assessment_status", [
  "DRAFT",
  "SUBMITTED",
  "LOCKED",
]);

export const finalGradeStatusEnum = pgEnum("final_grade_status", [
  "DRAFT",
  "FINAL",
  "LOCKED",
]);

export const attendancePolicyEnum = pgEnum("attendance_policy", [
  "ALPA_ONLY",
  "ALL_ABSENCES",
]);

export type Role = (typeof roleEnum.enumValues)[number];
export type SemesterName = (typeof semesterNameEnum.enumValues)[number];
export type TimeSlotKind = (typeof timeSlotKindEnum.enumValues)[number];
export type Gender = (typeof genderEnum.enumValues)[number];
export type AttendanceStatus = (typeof attendanceStatusEnum.enumValues)[number];
export type EnrollmentStatus = (typeof enrollmentStatusEnum.enumValues)[number];
export type PromotionAction = (typeof promotionActionEnum.enumValues)[number];
export type PromotionBatchStatus =
  (typeof promotionBatchStatusEnum.enumValues)[number];
export type ScheduleRunStatus =
  (typeof scheduleRunStatusEnum.enumValues)[number];
export type CalendarEventKind =
  (typeof calendarEventKindEnum.enumValues)[number];
export type AssessmentMode = (typeof assessmentModeEnum.enumValues)[number];
export type AssessmentStatus =
  (typeof assessmentStatusEnum.enumValues)[number];
export type FinalGradeStatus =
  (typeof finalGradeStatusEnum.enumValues)[number];
export type AttendancePolicy =
  (typeof attendancePolicyEnum.enumValues)[number];

export const ATTENDANCE_STATUSES = attendanceStatusEnum.enumValues;
export const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = {
  SAKIT: "Sakit",
  IZIN: "Izin",
  ALPA: "Alpa",
  DISPENSASI: "Dispensasi",
};

export const ENROLLMENT_STATUS_LABELS: Record<EnrollmentStatus, string> = {
  ACTIVE: "Aktif",
  COMPLETED: "Selesai",
  GRADUATED: "Lulus",
  TRANSFERRED: "Pindah",
  DROPPED_OUT: "Keluar",
};

export const PROMOTION_ACTION_LABELS: Record<PromotionAction, string> = {
  PROMOTE: "Naik kelas",
  RETAIN: "Tinggal kelas",
  GRADUATE: "Lulus",
  TRANSFERRED: "Pindah",
  DROPPED_OUT: "Keluar",
};

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Admin",
  GURU: "Guru",
  WAKA_KURIKULUM: "Waka Kurikulum",
};

export const DAY_NAMES = [
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
  "Minggu",
] as const;

export const TIME_SLOT_KIND_LABELS: Record<TimeSlotKind, string> = {
  LESSON: "Jam pelajaran",
  BREAK: "Istirahat",
  PRAYER: "Sholat / ibadah",
};

export const SCHEDULE_RUN_STATUS_LABELS: Record<ScheduleRunStatus, string> = {
  DRAFT: "Draft",
  COMMITTED: "Diterapkan",
  CANCELLED: "Dibatalkan",
};

export const CALENDAR_EVENT_KIND_LABELS: Record<CalendarEventKind, string> = {
  HOLIDAY: "Hari libur",
  EXAM: "Ujian",
  EVENT: "Kegiatan",
  OTHER: "Lainnya",
};

export const ASSESSMENT_MODE_LABELS: Record<AssessmentMode, string> = {
  FORMATIF: "Formatif",
  SUMATIF: "Sumatif",
};

export const ASSESSMENT_STATUS_LABELS: Record<AssessmentStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Selesai diisi",
  LOCKED: "Terkunci",
};

export const FINAL_GRADE_STATUS_LABELS: Record<FinalGradeStatus, string> = {
  DRAFT: "Draft",
  FINAL: "Final",
  LOCKED: "Terkunci",
};

export const ATTENDANCE_POLICY_LABELS: Record<AttendancePolicy, string> = {
  ALPA_ONLY: "Hanya alpa yang mengurangi",
  ALL_ABSENCES: "Semua ketidakhadiran mengurangi",
};
