import {
  SidebarMenuButton,
  SidebarMenuItem,
} from "@avazal/ui/components/ui/sidebar-menu";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { CountTone, SidebarItem } from "@/components/mail/sidebar-items";

const COUNT_TONES: Record<CountTone, string> = {
  muted: "text-ink-muted",
  brand: "text-brand-text",
  faint: "text-ink-faint",
};

export function SidebarNavItem({
  item,
  active,
  count,
}: {
  readonly item: SidebarItem;
  readonly active: boolean;
  readonly count: number | undefined;
}) {
  const showCount = count !== undefined && !(item.hideZero && count === 0);
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        className="h-[30px] gap-[9px] rounded-md px-2 text-[13px] text-ink-secondary leading-4 data-active:text-ink [&_svg]:size-[15px]"
        isActive={active}
        render={<Link params={{ view: item.view }} to="/mail/$view" />}
      >
        {item.kind === "icon" ? (
          <item.icon
            className={cn(active ? "text-ink-secondary" : "text-icon")}
          />
        ) : (
          <span className="flex w-[15px] shrink-0 justify-center">
            <span className={cn("size-[7px] rounded-full", item.dot)} />
          </span>
        )}
        <span className="flex-1">{item.label}</span>
        {showCount ? (
          <span
            className={cn("text-xs leading-4", COUNT_TONES[item.countTone])}
          >
            {count}
          </span>
        ) : null}
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
