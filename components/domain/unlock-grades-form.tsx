"use client";

import { Loader2 } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import {
  initialActionState,
  type ActionState,
} from "@/lib/validators/common";

export function UnlockGradesForm({
  action,
  semesterId,
  classId,
  subjectId,
  studentCount,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  semesterId: string;
  classId: string;
  subjectId: string;
  studentCount: number;
}) {
  const [state, formAction, isPending] = useActionState(
    action,
    initialActionState,
  );
  const { toast } = useToast();
  const shownState = useRef<ActionState | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [reason, setReason] = useState("");
  const [open, setOpen] = useState(false);
  const reasonValid = reason.trim().length >= 5;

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
      <input type="hidden" name="semesterId" value={semesterId} />
      <input type="hidden" name="classId" value={classId} />
      <input type="hidden" name="subjectId" value={subjectId} />
      <Field
        label="Alasan unlock"
        htmlFor="reason"
        name="reason"
        required
        hint="Minimal 5 karakter; tercatat di audit log."
        error={state.fieldErrors?.reason}
      >
        <Input
          id="reason"
          name="reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Contoh: perbaikan nilai setelah rapat"
          required
        />
      </Field>
      <Button
        type="button"
        variant="danger"
        disabled={!reasonValid || isPending}
        onClick={() => setOpen(true)}
      >
        Buka Kunci Nilai
      </Button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Buka kunci nilai?"
        description={`Kunci nilai untuk ${studentCount} siswa akan dibuka sehingga nilai dapat diubah kembali sampai difinalisasi ulang. Alasan: ${reason.trim()}`}
        size="sm"
      >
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
            variant="danger"
            disabled={!reasonValid || isPending}
            onClick={(event) => {
              event.preventDefault();
              if (!reasonValid) return;
              setOpen(false);
              formRef.current?.requestSubmit();
            }}
          >
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : null}
            Ya, buka kunci
          </Button>
        </div>
      </Modal>
    </form>
  );
}
