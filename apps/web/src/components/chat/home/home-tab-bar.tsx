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
    <div className="no-scrollbar flex h-9 shrink-0 items-center gap-2.5 overflow-x-auto overflow-y-hidden pr-3 pb-1.5 pl-3.5">
      <HomeTabs label={label}>{children}</HomeTabs>
      {aside === null ? null : (
        <span className="ml-auto flex shrink-0 items-center">{aside}</span>
      )}
    </div>
  );
}
