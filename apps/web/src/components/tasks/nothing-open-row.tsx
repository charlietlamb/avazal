export function NothingOpenRow({ filtered }: { readonly filtered: boolean }) {
  return (
    <span className="flex h-full w-full items-center gap-2.5 pl-12 text-ink-muted text-label leading-4.5">
      {filtered ? "No open items match" : "Nothing open"}
    </span>
  );
}
