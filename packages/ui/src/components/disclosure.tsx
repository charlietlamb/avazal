import { Collapsible } from "@base-ui/react/collapsible";
import { CaretDownIcon } from "@phosphor-icons/react";
import type { ComponentProps, ReactNode } from "react";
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

export function DisclosureLink({ children }: { readonly children: ReactNode }) {
  return (
    <DisclosureTrigger className="inline-flex items-center gap-1 self-start rounded-sm font-medium text-brand-text text-xs leading-4 hover:underline focus-visible:underline">
      {children}
      <CaretDownIcon
        aria-hidden="true"
        className="size-3 transition-transform duration-150 group-data-[panel-open]/disclosure:rotate-180"
        weight="bold"
      />
    </DisclosureTrigger>
  );
}
