import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { MailLink } from "@/components/mail/shell/mail-link";
import type { MailTarget } from "@/mail/state/mail-navigation";

export function MailNavItem({
  active,
  children,
  className,
  count,
  design,
  go,
  icon,
  trailing,
}: {
  readonly active: boolean;
  readonly children: ReactNode;
  readonly className?: string;
  readonly count?: number;
  readonly design: string;
  readonly go: MailTarget;
  readonly icon: ReactNode;
  readonly trailing?: ReactNode;
}) {
  return (
    <SidebarItem>
      <SidebarItem.Button
        active={active}
        className={cn(
          "data-active:bg-alpha-8 data-active:font-semibold",
          className
        )}
        data-design={design}
        render={<MailLink go={go} />}
      >
        <SidebarItem.Icon>{icon}</SidebarItem.Icon>
        <SidebarItem.Label>{children}</SidebarItem.Label>
        {trailing}
        {count === undefined ? null : (
          <SidebarItem.Slot
            className="w-4.5 justify-center group-data-active/menu-button:text-ink-muted"
            variant="count"
          >
            {count || ""}
          </SidebarItem.Slot>
        )}
      </SidebarItem.Button>
    </SidebarItem>
  );
}
