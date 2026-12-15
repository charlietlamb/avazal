import { Pill } from "@avazal/ui/components/pill/pill";
import { cn } from "@avazal/ui/lib/utils";
import type { MouseEvent } from "react";

export const ROW_ACTION =
  "flex h-6 items-center rounded-sm font-medium text-xs leading-5";

export function JoinButton({
  joining,
  onJoin,
}: {
  readonly joining: boolean;
  readonly onJoin: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <Pill
      className={cn(ROW_ACTION, "px-3")}
      disabled={joining}
      onClick={onJoin}
      render={<button type="button" />}
      variant="action"
    >
      Join
    </Pill>
  );
}
