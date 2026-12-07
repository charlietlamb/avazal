export function RunCount({ count }: { readonly count: number }) {
  return (
    <span className="shrink-0 rounded-sm bg-alpha-4 px-1.5 font-medium text-ink-muted text-xs/5 tabular-nums">
      {`${count}×`}
    </span>
  );
}
