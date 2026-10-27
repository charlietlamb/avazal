export function CountBadge({ count }: { readonly count: number }) {
  return (
    <span className="flex h-4 min-w-4.5 shrink-0 items-center justify-center rounded-full bg-brand px-1.25 font-semibold text-2xs text-primary-foreground tabular-nums leading-3">
      {count}
    </span>
  );
}
