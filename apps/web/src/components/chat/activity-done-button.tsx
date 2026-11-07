import { Button } from "@avazal/ui/components/buttons/button";
import { CheckIcon } from "@/components/icons/app-icons";

export function ActivityDoneButton({
  onDone,
}: {
  readonly onDone: () => void;
}) {
  return (
    <Button onClick={onDone} size="compact-xs" variant="hairline">
      <CheckIcon className="size-2.75 text-ink-secondary" />
      Done
    </Button>
  );
}
