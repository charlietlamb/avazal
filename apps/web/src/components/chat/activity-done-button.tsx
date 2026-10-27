import { Button } from "@avazal/ui/components/button";
import { CheckIcon } from "@/components/mail/nav-icons";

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
