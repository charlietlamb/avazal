import { Collapsible } from "@base-ui/react/collapsible";
import type { ComponentProps } from "react";
import { cn } from "../lib/utils";

export const Disclosure = Collapsible.Root;

export function DisclosurePanel({
  className,
  ...props
}: ComponentProps<typeof Collapsible.Panel>) {
  return <Collapsible.Panel className={cn("min-w-0", className)} {...props} />;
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
