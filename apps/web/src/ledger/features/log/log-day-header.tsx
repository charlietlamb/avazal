export function LogDayHeader({ label }: { readonly label: string }) {
  return (
    <div className="flex h-9 shrink-0 items-center gap-3 px-2">
      <div className="font-medium text-ink-muted text-xs/4">{label}</div>
    </div>
  );
}
