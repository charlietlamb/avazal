import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import type { ReactNode } from "react";
import { HomeTabs } from "@/components/chat/home/home-tabs";

export function HomeTabBar({
  aside = null,
  children,
  label,
}: {
  readonly aside?: ReactNode;
  readonly children: ReactNode;
  readonly label: string;
}) {
  return (
    <HeaderBar
      className="no-scrollbar h-auto gap-2.5 overflow-x-auto overflow-y-hidden"
      size="sm"
    >
      <HomeTabs label={label}>{children}</HomeTabs>
      {aside}
    </HeaderBar>
  );
}
