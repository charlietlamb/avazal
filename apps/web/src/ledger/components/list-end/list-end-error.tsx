import { Button } from "@/ledger/components/controls/button";

export function ListEndError({
  label,
  onRetry,
}: {
  readonly label: string;
  readonly onRetry: () => void;
}) {
  return (
    <div className="flex h-8.5 items-center gap-2 px-2" role="alert">
      <div className="text-ink-muted text-label/4.5">{label}</div>
      <Button onClick={onRetry} variant="ghost">
        Retry
      </Button>
    </div>
  );
}
