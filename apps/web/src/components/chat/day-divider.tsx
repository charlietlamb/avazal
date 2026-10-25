export function DayDivider({ label }: { readonly label: string }) {
  return (
    <div
      className="flex h-10 shrink-0 items-center gap-2.5 px-6 pt-4.5 pb-1.5"
      data-day-divider=""
    >
      <span className="font-medium text-ink-subtle text-xs">{label}</span>
      <span className="h-px flex-1 bg-border-subtle" />
    </div>
  );
}
