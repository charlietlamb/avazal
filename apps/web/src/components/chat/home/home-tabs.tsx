import { Tabs } from "@avazal/ui/components/tabs/tabs";
import type { ReactNode } from "react";

export function HomeTabs({
  children,
  label,
}: {
  readonly children: ReactNode;
  readonly label: string;
}) {
  return (
    <Tabs aria-label={label} className="shrink-0" size="md" variant="track">
      {children}
    </Tabs>
  );
}
