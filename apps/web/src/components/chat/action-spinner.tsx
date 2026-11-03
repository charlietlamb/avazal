import { cn, SPIN } from "@avazal/ui/lib/utils";
import { CircleNotchIcon } from "@phosphor-icons/react";

export function ActionSpinner() {
  return <CircleNotchIcon className={cn("size-2.5", SPIN)} weight="bold" />;
}
