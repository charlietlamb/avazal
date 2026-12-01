import { Button } from "@avazal/ui/components/buttons/button";
import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react";

export function DraftStaleActions({
  note,
  onKeep,
  onRedraft,
}: {
  readonly note: string;
  readonly onKeep: () => void;
  readonly onRedraft: () => void;
}) {
  return (
    <>
      <span className="min-w-0 shrink-0 truncate text-ink-muted text-xs leading-4">
        {note}
      </span>
      <Button
        className="gap-1.5 rounded-control font-medium"
        onClick={onRedraft}
        size="compact-sm"
        variant="default"
      >
        <ArrowCounterClockwiseIcon
          aria-hidden
          className="size-2.75"
          weight="bold"
        />
        Redraft
      </Button>
      <Button onClick={onKeep} size="compact-sm" variant="quiet">
        Keep
      </Button>
    </>
  );
}
