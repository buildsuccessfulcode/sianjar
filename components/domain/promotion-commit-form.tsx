"use client";

import { Loader2 } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import {
  initialActionState,
  type ActionState,
} from "@/lib/validators/common";

export function CommitPromotionForm({
  action,
  returnTo,
  fromAcademicYearId,
  toAcademicYearId,
  summary,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  returnTo: string;
  fromAcademicYearId: string;
  toAcademicYearId: string;
  summary: {
    totalStudents: number;
    promote: number;
    retain: number;
    graduate: number;
  };
}) {
  const [state, formAction, isPending] = useActionState(
    action,
    initialActionState,
  );
  const { toast } = useToast();
  const shownState = useRef<ActionState | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [checked, setChecked] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!state.message || shownState.current === state) return;
    shownState.current = state;
    toast({
      title: state.status === "success" ? "Berhasil" : "Gagal",
      description: state.message,
      variant: state.status === "success" ? "success" : "error",
    });
  }, [state, toast]);

  return (
    <form ref={formRef} action={formAction} className="space-y-3">
      <input type="hidden" name="returnTo" value={returnTo} />
      <input type="hidden" name="fromAcademicYearId" value={fromAcademicYearId} />
      <input type="hidden" name="toAcademicYearId" value={toAcademicYearId} />
      <input type="hidden" name="confirm" value={checked ? "on" : ""} />

      <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
        Ringkasan dampak:{" "}
        <span className="font-semibold text-slate-900">
          {summary.totalStudents} siswa aktif
        </span>{" "}
        · {summary.promote} naik kelas · {summary.graduate} lulus ·{" "}
        {summary.retain} tinggal. Aksi ini membuat enrollment tahun ajaran
        tujuan dan tidak menghapus enrollment asal.
      </div>

      <Button
        type="button"
        onClick={() => setOpen(true)}
        disabled={isPending}
      >
        Commit Promosi
      </Button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Commit naik kelas?"
        description={`${summary.totalStudents} siswa akan diproses: ${summary.promote} naik kelas, ${summary.graduate} lulus, ${summary.retain} tinggal. Tindakan ini tidak dapat dibatalkan setelah tahun ajaran tujuan diaktifkan.`}
        size="sm"
      >
        <div className="space-y-4">
          <Checkbox
            id="confirm-promotion"
            label="Saya sudah memeriksa pratinjau dan memahami aksi ini."
            checked={checked}
            onChange={(event) => setChecked(event.target.checked)}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              disabled={!checked || isPending}
              onClick={(event) => {
                event.preventDefault();
                if (!checked) return;
                setOpen(false);
                formRef.current?.requestSubmit();
              }}
            >
              {isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : null}
              Ya, commit promosi
            </Button>
          </div>
        </div>
      </Modal>
    </form>
  );
}
