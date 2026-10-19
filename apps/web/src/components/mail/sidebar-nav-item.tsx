import {
  SidebarMenuButton,
  SidebarMenuItem,
} from "@avazal/ui/components/ui/sidebar-menu";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { MailLink } from "@/components/mail/mail-link";
import type { MailTarget } from "@/mail/mail-navigation";

export function SidebarNavItem({
  active = false,
  count,
  emphasis = false,
  label,
  go,
  marker,
}: {
  readonly active?: boolean;
  readonly count: number | undefined;
  readonly emphasis?: boolean;
  readonly go: MailTarget;
  readonly label: string;
  readonly marker: ReactNode;
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        className="h-[30px] gap-[9px] rounded-md px-2 text-[13px] text-ink-secondary leading-4 data-active:font-medium data-active:text-ink [&_svg]:size-[15px]"
        isActive={active}
        render={<MailLink go={go} />}
      >
        <span className="flex w-[15px] shrink-0 justify-center">{marker}</span>
        <span className="flex-1 truncate">{label}</span>
        {count === undefined ? null : (
          <span
            className={cn(
              "text-xs tabular-nums leading-4",
              emphasis ? "text-ink-muted" : "text-ink-faint"
            )}
          >
            {count}
          </span>
        )}
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
