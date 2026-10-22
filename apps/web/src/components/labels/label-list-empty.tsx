export function LabelListEmpty() {
  return (
    <div className="flex min-h-14 flex-col justify-center px-4 py-2">
      <span className="text-ink-secondary text-label leading-5">
        No labels yet
      </span>
      <span className="text-ink-faint text-xs leading-4">
        Labels group mail by what it's about, like investors or customers.
      </span>
    </div>
  );
}
