export function RowSortingTag({ sorting }: { readonly sorting: boolean }) {
  if (!sorting) {
    return null;
  }
  return (
    <span
      className="flex h-[18px] shrink-0 items-center rounded-[5px] px-1.5 text-[11px] text-ink-faint leading-3 shadow-[inset_0_0_0_1px_var(--ring-line)]"
      title="Avazal is still deciding which tab this belongs in"
    >
      Sorting
    </span>
  );
}
