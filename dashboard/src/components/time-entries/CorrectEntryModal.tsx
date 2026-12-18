import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { ModalShell } from '@/components/ui/MotionPrimitives';
import { api, ApiError } from '@/lib/api';
import {
  formatDateTime,
  fromDateTimeLocalValue,
  toDateTimeLocalValue,
} from '@/lib/format';
import type { TimeEntry } from '@/types/api';

interface CorrectEntryModalProps {
  entry: TimeEntry | null;
  onClose: () => void;
}

export function CorrectEntryModal({ entry, onClose }: CorrectEntryModalProps) {
  const queryClient = useQueryClient();
  const [clockIn, setClockIn] = useState('');
  const [clockOut, setClockOut] = useState('');
  const [correctionNote, setCorrectionNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (entry) {
      setClockIn(toDateTimeLocalValue(entry.clock_in));
      setClockOut(toDateTimeLocalValue(entry.clock_out));
      setCorrectionNote(entry.correction_note ?? '');
      setFormError(null);
    }
  }, [entry]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!entry) throw new Error('No entry selected');
      return api.correctTimeEntry(entry.id, {
        clockIn: clockIn ? fromDateTimeLocalValue(clockIn) : undefined,
        clockOut: clockOut ? fromDateTimeLocalValue(clockOut) : undefined,
        correctionNote: correctionNote.trim(),
      });
    },
    onSuccess: () => {
      toast.success('Time entry corrected and saved');
      void queryClient.invalidateQueries({ queryKey: ['time-entries'] });
      void queryClient.invalidateQueries({ queryKey: ['reports'] });
      void queryClient.invalidateQueries({ queryKey: ['live-clocked-in'] });
      onClose();
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Failed to correct entry';
      setFormError(msg);
      toast.error(msg);
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!clockIn && !clockOut) {
      setFormError('Please provide clock-in or clock-out time.');
      return;
    }
    if (clockIn && clockOut && Date.parse(clockOut) <= Date.parse(clockIn)) {
      setFormError('Clock-out must be later than clock-in.');
      return;
    }
    if (correctionNote.trim().length < 3) {
      setFormError('A correction note (at least 3 characters) is mandatory.');
      return;
    }

    mutation.mutate();
  };

  return (
    <ModalShell
      open={Boolean(entry)}
      onClose={onClose}
      title="Correct Time Entry"
      subtitle={
        entry
          ? `${entry.employee?.name ?? 'Employee'} • Recorded ${formatDateTime(
              entry.clock_in
            )}`
          : undefined
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Clock In
            </label>
            <input
              type="datetime-local"
              value={clockIn}
              onChange={(e) => setClockIn(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Clock Out
            </label>
            <input
              type="datetime-local"
              value={clockOut}
              onChange={(e) => setClockOut(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Correction Note <span className="text-rose-500">*</span>
          </label>
          <textarea
            rows={3}
            value={correctionNote}
            onChange={(e) => setCorrectionNote(e.target.value)}
            placeholder="Explain why this punch is being adjusted (e.g. Forgot to clock out at site exit)"
            required
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Required for audit log. Break rules and overtime will be recalculated automatically.
          </p>
        </div>

        {formError ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
            {formError}
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-indigo-700 active:scale-[0.98] disabled:opacity-60"
          >
            {mutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Save Correction
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
