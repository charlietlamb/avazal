export interface StaffStat {
  readonly label: string;
  readonly value: string;
  readonly of?: string;
}

export function StaffStats({
  stats,
}: {
  readonly stats: readonly StaffStat[];
}) {
  return (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-6 pb-7 shadow-[inset_0_-0.5px_0_var(--color-border-subtle)]">
      {stats.map((stat) => (
        <div className="flex min-w-0 flex-col gap-1.5" key={stat.label}>
          <dt className="truncate text-ink-faint text-label/4.5">
            {stat.label}
          </dt>
          <dd className="flex items-baseline gap-1.5">
            <span className="font-semibold text-[22px]/7 text-ink tabular-nums tracking-[-0.02em]">
              {stat.value}
            </span>
            {stat.of ? (
              <span className="text-ink-faint text-label/4.5 tabular-nums">
                of {stat.of}
              </span>
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
