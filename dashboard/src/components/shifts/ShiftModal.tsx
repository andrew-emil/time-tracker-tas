import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { ModalShell } from '@/components/ui/MotionPrimitives';
import { api, ApiError } from '@/lib/api';
import { fromDateTimeLocalValue, toDateTimeLocalValue } from '@/lib/format';
import type { ShiftWithEmployee, UserProfile } from '@/types/api';

interface ShiftModalProps {
  open: boolean;
  onClose: () => void;
  employees: UserProfile[];
  editingShift?: ShiftWithEmployee | null;
  defaultUserId?: string;
  defaultDate?: string; // YYYY-MM-DD
}

const PRESET_LOCATIONS = ['Cairo HQ', 'Maadi Branch', 'New Cairo Hub', 'Remote'];

export function ShiftModal({
  open,
  onClose,
  employees,
  editingShift,
  defaultUserId,
  defaultDate,
}: ShiftModalProps) {
  const queryClient = useQueryClient();
  const isEditing = Boolean(editingShift);

  const [userId, setUserId] = useState('');
  const [plannedStart, setPlannedStart] = useState('');
  const [plannedEnd, setPlannedEnd] = useState('');
  const [location, setLocation] = useState('Cairo HQ');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (editingShift) {
      setUserId(editingShift.user_id);
      setPlannedStart(toDateTimeLocalValue(editingShift.planned_start));
      setPlannedEnd(toDateTimeLocalValue(editingShift.planned_end));
      setLocation(editingShift.location);
    } else {
      const firstEmployee =
        defaultUserId ||
        employees.find((e) => e.role === 'employee')?.id ||
        employees[0]?.id ||
        '';
      const baseDate = defaultDate || new Date().toISOString().slice(0, 10);
      setUserId(firstEmployee);
      setPlannedStart(`${baseDate}T09:00`);
      setPlannedEnd(`${baseDate}T17:00`);
      setLocation('Cairo HQ');
    }
  }, [open, editingShift, defaultUserId, defaultDate, employees]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editingShift) {
        return api.updateShift(editingShift.id, {
          plannedStart: fromDateTimeLocalValue(plannedStart),
          plannedEnd: fromDateTimeLocalValue(plannedEnd),
          location: location.trim(),
        });
      }
      return api.createShift({
        userId,
        plannedStart: fromDateTimeLocalValue(plannedStart),
        plannedEnd: fromDateTimeLocalValue(plannedEnd),
        location: location.trim(),
      });
    },
    onSuccess: () => {
      toast.success(isEditing ? 'Shift updated' : 'Shift scheduled');
      void queryClient.invalidateQueries({ queryKey: ['shifts'] });
      onClose();
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Failed to save shift';
      setFormError(msg);
      toast.error(msg);
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async () => {
      if (!editingShift) throw new Error('No shift selected');
      return api.updateShift(editingShift.id, { status: 'cancelled' });
    },
    onSuccess: () => {
      toast.success('Shift cancelled');
      void queryClient.invalidateQueries({ queryKey: ['shifts'] });
      onClose();
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Failed to cancel shift';
      toast.error(msg);
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!userId) {
      setFormError('Please select an employee.');
      return;
    }
    if (Date.parse(plannedEnd) <= Date.parse(plannedStart)) {
      setFormError('Shift end time must be after start time.');
      return;
    }
    if (location.trim().length < 2) {
      setFormError('Please enter a valid location.');
      return;
    }
    saveMutation.mutate();
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit Planned Shift' : 'Schedule New Shift'}
      subtitle={
        isEditing
          ? `Update schedule or cancel shift for ${editingShift?.employee?.name ?? 'employee'}`
          : 'Assign planned hours and work location'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Employee
          </label>
          <select
            value={userId}
            disabled={isEditing}
            onChange={(e) => setUserId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name} ({emp.role})
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Start Time
            </label>
            <input
              type="datetime-local"
              value={plannedStart}
              onChange={(e) => setPlannedStart(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              End Time
            </label>
            <input
              type="datetime-local"
              value={plannedEnd}
              onChange={(e) => setPlannedEnd(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Location
          </label>
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            required
            placeholder="e.g. Cairo HQ"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {PRESET_LOCATIONS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setLocation(preset)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                  location === preset
                    ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        {formError ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
            {formError}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          {isEditing && editingShift?.status === 'scheduled' ? (
            <button
              type="button"
              disabled={cancelMutation.isPending}
              onClick={() => cancelMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300"
            >
              {cancelMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              Cancel Shift
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-indigo-700 active:scale-[0.98] disabled:opacity-60"
            >
              {saveMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {isEditing ? 'Save Changes' : 'Create Shift'}
            </button>
          </div>
        </div>
      </form>
    </ModalShell>
  );
}
