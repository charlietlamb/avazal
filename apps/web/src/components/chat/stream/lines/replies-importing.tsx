import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";

export function RepliesImporting() {
  return (
    <output
      aria-live="polite"
      className="flex h-9 items-center gap-2 px-5 text-ink-muted text-xs"
    >
      <RingSpinner size={12} strokeWidth={2} />
      Loading replies from Slack…
    </output>
  );
}
