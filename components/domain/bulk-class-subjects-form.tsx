"use client";

import { useMemo, useState } from "react";
import { CheckCheck, Search, Wand2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { cn } from "@/lib/utils";

type SubjectOption = {
  id: string;
  code: string;
  name: string;
};

const DEFAULT_PERIODS = "2";

export function BulkClassSubjectsForm({
  classId,
  subjects,
}: {
  classId: string;
  subjects: SubjectOption[];
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [quickPeriods, setQuickPeriods] = useState(DEFAULT_PERIODS);
  const [quickSession, setQuickSession] = useState("");

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return subjects;
    return subjects.filter(
      (subject) =>
        subject.code.toLowerCase().includes(term) ||
        subject.name.toLowerCase().includes(term),
    );
  }, [subjects, query]);

  const selectedIds = Object.keys(selected);
  const totalPeriods = selectedIds.reduce(
    (total, id) => total + (Number(selected[id]) || 0),
    0,
  );
  const allFilteredSelected =
    filtered.length > 0 && filtered.every((subject) => subject.id in selected);

  const toggle = (id: string) => {
    setSelected((current) => {
      const next = { ...current };
      if (id in next) delete next[id];
      else next[id] = DEFAULT_PERIODS;
      return next;
    });
  };

  const toggleAllFiltered = () => {
    setSelected((current) => {
      const next = { ...current };
      if (allFilteredSelected) {
        for (const subject of filtered) delete next[subject.id];
      } else {
        for (const subject of filtered) {
          if (!(subject.id in next)) next[subject.id] = DEFAULT_PERIODS;
        }
      }
      return next;
    });
  };

  const applyQuickPeriods = () => {
    const value = Number(quickPeriods);
    if (!Number.isFinite(value) || value < 1) return;
    setSelected((current) => {
      const next = { ...current };
      for (const id of selectedIds) next[id] = String(value);
      return next;
    });
  };

  return (
    <>
      <input type="hidden" name="classId" value={classId} />
      {selectedIds.map((id) => (
        <input
          key={`subject_${id}`}
          type="hidden"
          name={`subject_${id}`}
          value={selected[id] || "1"}
        />
      ))}
      {selectedIds.map((id) => (
        <input
          key={`session_${id}`}
          type="hidden"
          name={`session_${id}`}
          value={quickSession}
        />
      ))}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Cari kode atau nama mapel..."
          className="pl-9"
          aria-label="Cari mapel"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-slate-600">
          <span className="font-medium text-slate-900">{selectedIds.length}</span>{" "}
          mapel dipilih · {totalPeriods} JP / minggu
        </span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleAllFiltered}
            disabled={filtered.length === 0}
            className="font-medium text-indigo-600 disabled:cursor-not-allowed disabled:text-slate-400"
          >
            {allFilteredSelected ? "Batal pilih" : "Pilih semua"}
          </button>
          <button
            type="button"
            onClick={() => setSelected({})}
            disabled={selectedIds.length === 0}
            className="text-slate-500 disabled:cursor-not-allowed disabled:text-slate-300"
          >
            Bersihkan
          </button>
        </div>
      </div>

      <div className="flex items-end gap-2 rounded-lg border border-indigo-100 bg-indigo-50/60 p-3">
        <div className="space-y-1.5">
          <label
            htmlFor="quickPeriods"
            className="text-xs font-medium text-slate-600"
          >
            JP untuk mapel terpilih
          </label>
          <Input
            id="quickPeriods"
            type="number"
            min={1}
            max={40}
            value={quickPeriods}
            onChange={(event) => setQuickPeriods(event.target.value)}
            className="h-9 w-24 py-1.5"
          />
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={applyQuickPeriods}
          disabled={selectedIds.length === 0}
        >
          <Wand2 className="h-4 w-4" />
          Terapkan
        </Button>
        <div className="space-y-1.5">
          <label
            htmlFor="quickSession"
            className="text-xs font-medium text-slate-600"
          >
            JP per pertemuan (opsional)
          </label>
          <Input
            id="quickSession"
            type="number"
            min={1}
            max={40}
            placeholder="Otomatis"
            value={quickSession}
            onChange={(event) => setQuickSession(event.target.value)}
            className="h-9 w-24 py-1.5"
          />
        </div>
      </div>

      <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
        {filtered.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-slate-500">
            Tidak ada mapel yang cocok dengan pencarian.
          </p>
        ) : (
          filtered.map((subject) => {
            const checked = subject.id in selected;
            return (
              <div
                key={subject.id}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 text-sm transition-colors",
                  checked ? "bg-indigo-50/40" : "hover:bg-slate-50",
                )}
              >
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(subject.id)}
                    className="h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="min-w-0">
                    <span className="block font-medium text-slate-900">
                      {subject.name}
                    </span>
                    <span className="block font-mono text-xs text-slate-500">
                      {subject.code}
                    </span>
                  </span>
                </label>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Input
                    type="number"
                    min={1}
                    max={40}
                    value={selected[subject.id] ?? ""}
                    disabled={!checked}
                    placeholder="JP"
                    aria-label={`JP ${subject.name}`}
                    onChange={(event) =>
                      setSelected((current) => ({
                        ...current,
                        [subject.id]: event.target.value,
                      }))
                    }
                    onBlur={() =>
                      setSelected((current) =>
                        current[subject.id]
                          ? current
                          : { ...current, [subject.id]: DEFAULT_PERIODS },
                      )
                    }
                    className="h-9 w-20 py-1.5 text-center"
                  />
                  <span className="text-xs text-slate-500">JP</span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {selectedIds.length > 0 ? (
        <p className="flex items-center gap-1.5 text-xs text-emerald-600">
          <CheckCheck className="h-3.5 w-3.5" />
          Mapel yang sudah ada di kelas ini akan dilewati otomatis.
        </p>
      ) : (
        <p className="text-xs text-slate-500">
          Centang mapel yang ingin ditambahkan, lalu atur JP per minggu dan
          opsional JP per pertemuan.
        </p>
      )}
    </>
  );
}
