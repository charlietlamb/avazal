import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import type { ReactNode } from "react";
import { MailLink } from "@/components/mail/shell/mail-link";
import type { MailTarget } from "@/mail/state/mail-navigation";

export function MailNavItem({
  active,
  children,
  count,
  design,
  go,
  icon,
}: {
  readonly active: boolean;
  readonly children: ReactNode;
  readonly count?: number;
  readonly design: string;
  readonly go: MailTarget;
  readonly icon: ReactNode;
}) {
  return (
    <SidebarItem>
      <SidebarItem.Button
        active={active}
        data-design={design}
        render={<MailLink go={go} />}
      >
        <SidebarItem.Icon>{icon}</SidebarItem.Icon>
        <SidebarItem.Label>{children}</SidebarItem.Label>
        {count === undefined ? null : (
          <SidebarItem.Slot variant="count">{count}</SidebarItem.Slot>
        )}
      </SidebarItem.Button>
    </SidebarItem>
  );
}
