export function RunCount({ count }: { readonly count: number }) {
  const label = `${count} events`;
  return (
    <span
      className="shrink-0 rounded-sm bg-alpha-4 px-1.5 font-medium text-ink-muted text-xs/5 tabular-nums"
      title={label}
    >
      <span aria-hidden>{count}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}
