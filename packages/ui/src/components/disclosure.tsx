import { Collapsible } from "@base-ui/react/collapsible";
import type { ComponentProps } from "react";
import { cn } from "../lib/utils";

export const Disclosure = Collapsible.Root;

export function DisclosurePanel({
  className,
  ...props
}: ComponentProps<typeof Collapsible.Panel>) {
  return (
    <Collapsible.Panel
      className={cn(
        "h-(--collapsible-panel-height) min-w-0 overflow-hidden transition-[height] duration-200 ease-emphasised data-ending-style:h-0 data-starting-style:h-0 motion-reduce:transition-none",
        className
      )}
      {...props}
    />
  );
}

export function DisclosureTrigger({
  className,
  ...props
}: ComponentProps<typeof Collapsible.Trigger>) {
  return (
    <Collapsible.Trigger
      className={cn("group/disclosure outline-none", className)}
      {...props}
    />
  );
}
