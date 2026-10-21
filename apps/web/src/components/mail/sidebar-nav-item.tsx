import {
  SidebarMenuButton,
  SidebarMenuItem,
} from "@avazal/ui/components/ui/sidebar-menu";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { MailLink } from "@/components/mail/mail-link";
import { SidebarCount } from "@/components/mail/sidebar-count";
import type { MailTarget } from "@/mail/mail-navigation";

export const SIDEBAR_ITEM =
  "h-7 gap-2 rounded-sm px-2 text-[13px] text-ink-secondary leading-4 tracking-[-0.01em] data-active:font-medium data-active:text-ink [&_svg]:size-3.5 [&_svg]:text-icon data-active:[&_svg]:text-ink-secondary";

function ItemContent({
  count,
  strong,
  label,
  marker,
  trailing,
}: {
  readonly count: number | undefined;
  readonly strong: boolean;
  readonly label: string;
  readonly marker: ReactNode;
  readonly trailing?: ReactNode;
}) {
  return (
    <>
      <span className="flex w-3.5 shrink-0 justify-center">{marker}</span>
      <span className="flex-1 truncate">{label}</span>
      {count === undefined ? null : (
        <SidebarCount count={count} strong={strong} />
      )}
      {trailing}
    </>
  );
}

export function SidebarNavItem({
  active = false,
  count,
  strong = false,
  label,
  go,
  marker,
}: {
  readonly active?: boolean;
  readonly count: number | undefined;
  readonly strong?: boolean;
  readonly go: MailTarget;
  readonly label: string;
  readonly marker: ReactNode;
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        className={SIDEBAR_ITEM}
        isActive={active}
        render={<MailLink go={go} />}
      >
        <ItemContent
          count={count}
          label={label}
          marker={marker}
          strong={strong}
        />
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

export function SidebarLinkItem({
  active,
  label,
  marker,
  to,
}: {
  readonly active: boolean;
  readonly label: string;
  readonly marker: ReactNode;
  readonly to: "/calendar";
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        className={SIDEBAR_ITEM}
        isActive={active}
        render={<Link to={to} />}
      >
        <ItemContent
          count={undefined}
          label={label}
          marker={marker}
          strong={false}
        />
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

export function SidebarActionItem({
  label,
  marker,
  onClick,
  trailing,
}: {
  readonly label: string;
  readonly marker: ReactNode;
  readonly onClick: () => void;
  readonly trailing: ReactNode;
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton className={SIDEBAR_ITEM} onClick={onClick}>
        <ItemContent
          count={undefined}
          label={label}
          marker={marker}
          strong={false}
          trailing={trailing}
        />
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
