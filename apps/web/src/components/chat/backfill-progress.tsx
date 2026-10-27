import { RingSpinner } from "@/components/chat/ring-spinner";

export function BackfillProgress({
  percent,
  provider,
}: {
  readonly percent: number | null;
  readonly provider: string | null;
}) {
  return (
    <output aria-live="polite" className="flex flex-col">
      <span className="h-0.5 bg-alpha-4">
        <span
          className="block h-full bg-brand transition-[width] duration-300"
          style={{ width: `${percent ?? 0}%` }}
        />
      </span>
      <span className="flex h-9 items-center gap-2 px-6 text-xs">
        <RingSpinner className="text-ink-muted" size={12} strokeWidth={2} />
        <span className="text-ink-muted">
          {provider === null
            ? "Loading history"
            : `Loading history from ${provider}`}
        </span>
        {percent === null ? null : (
          <span className="text-ink-subtle tabular-nums">{percent}%</span>
        )}
      </span>
    </output>
  );
}
