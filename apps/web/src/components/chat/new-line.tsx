export function NewLine() {
  return (
    <div
      className="flex shrink-0 items-center gap-2.5 px-6 py-1.5"
      data-new-line=""
    >
      <span className="h-hairline flex-1 bg-edge" />
      <span className="font-semibold text-2xs text-ink leading-3.5">New</span>
    </div>
  );
}
