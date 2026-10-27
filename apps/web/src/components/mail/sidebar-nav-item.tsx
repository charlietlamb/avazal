import {
  SidebarMenuButton,
  SidebarMenuItem,
} from "@avazal/ui/components/ui/sidebar-menu";
import { SIDEBAR_ITEM } from "@avazal/ui/lib/list-styles";
import type { ReactNode } from "react";
import { MailLink } from "@/components/mail/mail-link";
import { SidebarSlot } from "@/components/mail/sidebar-slot";
import type { MailTarget } from "@/mail/mail-navigation";

function ItemContent({
  count,
  label,
  marker,
  trailing,
}: {
  readonly count: number | undefined;
  readonly label: string;
  readonly marker: ReactNode;
  readonly trailing?: ReactNode;
}) {
  return (
    <>
      <span className="flex w-3.5 shrink-0 justify-center">{marker}</span>
      <span className="flex-1 truncate">{label}</span>
      {count === undefined ? null : <SidebarSlot>{count}</SidebarSlot>}
      {trailing}
    </>
  );
}

export function SidebarNavItem({
  active = false,
  count,
  design,
  label,
  go,
  marker,
}: {
  readonly active?: boolean;
  readonly count: number | undefined;
  readonly design: string;
  readonly go: MailTarget;
  readonly label: string;
  readonly marker: ReactNode;
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        className={SIDEBAR_ITEM}
        data-design={design}
        isActive={active}
        render={<MailLink go={go} />}
      >
        <ItemContent count={count} label={label} marker={marker} />
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

export function SidebarActionItem({
  design,
  label,
  marker,
  onClick,
  trailing,
}: {
  readonly design: string;
  readonly label: string;
  readonly marker: ReactNode;
  readonly onClick: () => void;
  readonly trailing: ReactNode;
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        className={SIDEBAR_ITEM}
        data-design={design}
        onClick={onClick}
      >
        <ItemContent
          count={undefined}
          label={label}
          marker={marker}
          trailing={trailing}
        />
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
