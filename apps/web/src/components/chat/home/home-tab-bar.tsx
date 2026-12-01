import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { HomeTabs } from "@/components/chat/home/home-tabs";

export function HomeTabBar({
  aside = null,
  children,
  className,
  label,
  size,
}: {
  readonly aside?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
  readonly label: string;
  readonly size?: "sm" | "md";
}) {
  return (
    <HeaderBar
      className={cn(
        "no-scrollbar h-auto gap-2.5 overflow-x-auto overflow-y-hidden",
        className
      )}
      size="sm"
    >
      <HomeTabs label={label} size={size}>
        {children}
      </HomeTabs>
      {aside}
    </HeaderBar>
  );
}
