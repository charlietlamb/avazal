import type { ReactNode } from "react";
import { HomeHeader } from "@/components/chat/home/home-header";
import {
  type UnderlineTab,
  UnderlineTabs,
} from "@/components/chat/underline-tabs";

export function HomeTabsHeader({
  children,
  label,
  tabs,
}: {
  readonly children?: ReactNode;
  readonly label: string;
  readonly tabs: readonly UnderlineTab[];
}) {
  return (
    <HomeHeader className="gap-2.5">
      <UnderlineTabs label={label} tabs={tabs} />
      {children}
    </HomeHeader>
  );
}
