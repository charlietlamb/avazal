import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import type { ReactNode } from "react";

export function SettingsFrameNavGroup({
  children,
  label,
}: {
  readonly children: ReactNode;
  readonly label: string;
}) {
  return (
    <section className="flex flex-col gap-px">
      <h2 className="flex h-7 shrink-0 items-center px-2 font-medium text-ink-faint text-xs">
        {label}
      </h2>
      <SidebarMenu className="gap-px">{children}</SidebarMenu>
    </section>
  );
}
