import { Tabs } from "@avazal/ui/components/tabs/tabs";
import type { ReactNode, Ref } from "react";

export function TabFitRuler({
  children,
  more,
  ref,
  variant,
}: {
  readonly children: ReactNode;
  readonly more: ReactNode;
  readonly ref: Ref<HTMLElement>;
  readonly variant: "toolbar" | "underline";
}) {
  return (
    <Tabs
      aria-hidden="true"
      className="pointer-events-none invisible absolute top-0 left-0 w-max"
      inert
      ref={ref}
      render={<div />}
      size="md"
      variant={variant}
    >
      {children}
      <Tabs.Tab active={false} data-tab-more="" render={<span />}>
        {more}
      </Tabs.Tab>
    </Tabs>
  );
}
