import type { CheckOutcome } from "@/ledger/features/timeline/check-outcome";

export function CheckTally({
  outcomes,
}: {
  readonly outcomes: readonly CheckOutcome[];
}) {
  const failed = outcomes.filter((outcome) => outcome === "failed").length;
  return failed > 0 ? (
    <span
      className="flex h-5 shrink-0 items-center gap-1.25 whitespace-pre font-medium text-destructive text-xs/4 tabular-nums"
      title={`${failed} failed`}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {failed} failed
    </span>
  ) : null;
}
