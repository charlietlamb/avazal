import { Button } from "@avazal/ui/components/buttons/button";
import { cn } from "@avazal/ui/lib/utils";
import { ArrowClockwiseIcon } from "@phosphor-icons/react";

export function RecheckButton({
  checking,
  onClick,
}: {
  readonly checking: boolean;
  readonly onClick: () => void;
}) {
  return (
    <Button disabled={checking} onClick={onClick} size="mail" variant="line">
      <ArrowClockwiseIcon
        aria-hidden="true"
        className={cn(
          "size-3.25",
          checking && "animate-spin motion-reduce:animate-none"
        )}
      />
      Check again
    </Button>
  );
}
