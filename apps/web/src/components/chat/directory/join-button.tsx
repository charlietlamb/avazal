import { pillClass } from "@avazal/ui/lib/pill";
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
    <button
      className={pillClass({ variant: "action" }, cn(ROW_ACTION, "px-3"))}
      disabled={joining}
      onClick={onJoin}
      type="button"
    >
      Join
    </button>
  );
}
