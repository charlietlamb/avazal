export function SidebarCount({ count }: { readonly count: number }) {
  return (
    <span className="flex h-4 min-w-4.5 shrink-0 items-center justify-center rounded-tile bg-selected px-1.25 font-semibold text-2xs text-ink tabular-nums leading-3.5">
      {count}
    </span>
  );
}
