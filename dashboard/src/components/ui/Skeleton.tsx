export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton-shimmer rounded-lg ${className}`} />;
}

export function KpiCardSkeleton() {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-9 w-9 rounded-xl" />
      </div>
      <Skeleton className="mt-4 h-8 w-20" />
      <Skeleton className="mt-2 h-3.5 w-36" />
    </div>
  );
}

export function TableRowSkeleton({ columns = 6 }: { columns?: number }) {
  return (
    <tr className="border-b border-slate-100 dark:border-slate-800/80">
      {Array.from({ length: columns }).map((_, i) => (
        <td key={i} className="px-4 py-3.5">
          <Skeleton className={`h-4 ${i === 0 ? 'w-36' : 'w-20'}`} />
        </td>
      ))}
    </tr>
  );
}

export function ShiftGridSkeleton() {
  return (
    <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/90">
      {Array.from({ length: 5 }).map((_, rowIdx) => (
        <div key={rowIdx} className="grid grid-cols-8 gap-2.5">
          <Skeleton className="h-14 w-full rounded-xl" />
          {Array.from({ length: 7 }).map((__, colIdx) => (
            <Skeleton key={colIdx} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ))}
    </div>
  );
}
