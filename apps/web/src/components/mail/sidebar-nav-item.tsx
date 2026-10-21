import {
  SidebarMenuButton,
  SidebarMenuItem,
} from "@avazal/ui/components/ui/sidebar-menu";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { MailLink } from "@/components/mail/mail-link";
import type { MailTarget } from "@/mail/mail-navigation";

export const SIDEBAR_ITEM =
  "h-7 gap-2 rounded-sm px-2 py-0 font-medium text-[13px] text-ink-muted leading-4 tracking-[-0.01em] data-active:bg-selected data-active:text-ink [&_svg]:size-3.5 [&_svg]:text-icon data-active:[&_svg]:text-ink";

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
      {count === undefined ? null : (
        <span className="font-normal text-[11px] text-ink-faint tabular-nums leading-[14px]">
          {count}
        </span>
      )}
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

export function SidebarLinkItem({
  active,
  design,
  label,
  marker,
  to,
}: {
  readonly active: boolean;
  readonly design: string;
  readonly label: string;
  readonly marker: ReactNode;
  readonly to: "/calendar";
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        className={SIDEBAR_ITEM}
        data-design={design}
        isActive={active}
        render={<Link to={to} />}
      >
        <ItemContent count={undefined} label={label} marker={marker} />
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
