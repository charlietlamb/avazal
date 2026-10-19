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
      className="w-fit cursor-pointer text-left text-[13px] text-ink-faint leading-4 hover:text-ink-muted"
      onClick={onToggle}
      type="button"
    >
      {shown ? "••• Hide quoted text" : "••• Show quoted text"}
    </button>
  );
}
