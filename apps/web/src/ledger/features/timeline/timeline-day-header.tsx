export function TimelineDayHeader({ label }: { readonly label: string }) {
  return (
    <li className="mt-2.5 mb-1.5 flex h-7 shrink-0 items-center gap-3 first:mt-0">
      <span className="font-medium text-ink-faint text-xs/4">{label}</span>
      <span aria-hidden className="h-px grow bg-border-subtle" />
    </li>
  );
}
