export function QuotedToggle({
  shown,
  onToggle,
}: {
  readonly shown: boolean;
  readonly onToggle: () => void;
}) {
  return (
    <button
      aria-expanded={shown}
      aria-label={shown ? "Hide quoted text" : "Show quoted text"}
      className="flex h-5 cursor-pointer items-center rounded-item bg-alpha-4 px-1.5 font-semibold text-ink-faint text-xs leading-4 tracking-[0.08em] outline-none hover:bg-alpha-8 hover:text-ink-muted focus-visible:ring-2 focus-visible:ring-ring/40"
      onClick={onToggle}
      type="button"
    >
      ···
    </button>
  );
}
