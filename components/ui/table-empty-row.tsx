import Link from "next/link";
import { Inbox } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";

export function TableEmptyRow({
  colSpan,
  title = "Tidak ada data pada filter ini.",
  description = "Coba ubah kata kunci atau reset filter untuk melihat semua data.",
  resetHref,
  resetLabel = "Reset Filter",
}: {
  colSpan: number;
  title?: string;
  description?: string;
  resetHref?: string;
  resetLabel?: string;
}) {
  return (
    <TableRow>
      <TableCell colSpan={colSpan} className="px-4 py-12 text-center">
        <div className="mx-auto flex max-w-sm flex-col items-center gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400">
            <Inbox className="h-5 w-5" />
          </div>
          <p className="text-sm font-semibold text-slate-800">{title}</p>
          {description ? (
            <p className="text-xs text-slate-500">{description}</p>
          ) : null}
          {resetHref ? (
            <Link
              href={resetHref}
              className={buttonVariants({
                variant: "secondary",
                size: "sm",
                className: "mt-1",
              })}
            >
              {resetLabel}
            </Link>
          ) : null}
        </div>
      </TableCell>
    </TableRow>
  );
}
