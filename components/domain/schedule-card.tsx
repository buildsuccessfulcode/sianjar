import Link from "next/link";
import { ArrowRight, CircleAlert, CircleCheck, Clock, MapPin } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ScheduleCard({
  scheduleId,
  date,
  subjectName,
  className,
  periodStart,
  periodEnd,
  timeRange,
  room,
  journalId,
}: {
  scheduleId: string;
  date: string;
  subjectName: string;
  className: string;
  periodStart: number;
  periodEnd: number;
  timeRange?: string | null;
  room?: string | null;
  journalId: string | null;
}) {
  const filled = Boolean(journalId);

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(16,24,40,0.05)]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex shrink-0 flex-row items-baseline gap-2 sm:w-28 sm:flex-col sm:items-start sm:gap-0.5">
          <p className="flex items-center gap-1.5 text-sm font-semibold tabular-nums text-slate-900">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            {timeRange ?? `JP ${periodStart}–${periodEnd}`}
          </p>
          <p className="text-xs font-medium tabular-nums text-slate-500">
            JP {periodStart}–{periodEnd}
          </p>
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold text-slate-900">
            {subjectName}
          </h3>
          <p className="text-sm text-slate-600">{className}</p>
          {room ? (
            <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
              <MapPin className="h-3.5 w-3.5" />
              {room}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col items-stretch gap-2 sm:w-40 sm:items-end">
          <Badge variant={filled ? "done" : "pending"} className="self-start sm:self-end">
            {filled ? (
              <CircleCheck className="h-3.5 w-3.5" />
            ) : (
              <CircleAlert className="h-3.5 w-3.5" />
            )}
            {filled ? "Sudah diisi" : "Belum diisi"}
          </Badge>
          {filled && journalId ? (
            <Link
              href={`/jurnal/${journalId}`}
              className={cn(
                buttonVariants({ variant: "secondary" }),
                "w-full sm:w-auto",
              )}
            >
              Lihat / Edit
              <ArrowRight className="h-4 w-4" />
            </Link>
          ) : (
            <Link
              href={`/jurnal/isi/${scheduleId}?date=${date}`}
              className={cn(
                buttonVariants({ variant: "primary" }),
                "w-full sm:w-auto",
              )}
            >
              Isi Jurnal
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
