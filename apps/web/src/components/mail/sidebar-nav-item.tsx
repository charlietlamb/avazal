import {
  SidebarMenuButton,
  SidebarMenuItem,
} from "@avazal/ui/components/ui/sidebar-menu";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { MailLink } from "@/components/mail/mail-link";
import type { MailTarget } from "@/mail/mail-navigation";

const ITEM =
  "h-[30px] gap-[9px] rounded-sm px-2 text-[13px] text-ink-secondary leading-4 data-active:font-medium data-active:text-ink [&_svg]:size-[15px] [&_svg]:text-icon data-active:[&_svg]:text-ink-secondary";

const COUNT_TONES = {
  faint: "text-ink-faint",
  muted: "text-ink-muted",
  brand: "text-brand-text",
} as const;

export function SidebarNavItem({
  active = false,
  count,
  countTone = "faint",
  label,
  go,
  marker,
}: {
  readonly active?: boolean;
  readonly count: number | undefined;
  readonly countTone?: keyof typeof COUNT_TONES;
  readonly go: MailTarget;
  readonly label: string;
  readonly marker: ReactNode;
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        className={ITEM}
        isActive={active}
        render={<MailLink go={go} />}
      >
        <span className="flex w-[15px] shrink-0 justify-center">{marker}</span>
        <span className="flex-1 truncate">{label}</span>
        {count === undefined ? null : (
          <span
            className={cn(
              "text-xs tabular-nums leading-4",
              COUNT_TONES[countTone]
            )}
          >
            {count}
          </span>
        )}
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
        className={ITEM}
        isActive={active}
        render={<Link to={to} />}
      >
        <span className="flex w-[15px] shrink-0 justify-center">{marker}</span>
        <span className="flex-1 truncate">{label}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
