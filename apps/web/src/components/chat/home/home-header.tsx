import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import type { Icon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

export function HomeHeader({
  icon: Icon,
  title,
  tabs,
  children,
}: {
  readonly icon: Icon;
  readonly title: string;
  readonly tabs?: ReactNode;
  readonly children?: ReactNode;
}) {
  return (
    <>
      <HeaderBar className={tabs ? "gap-2 border-b-0" : "gap-2"} size="pane">
        <Icon
          aria-hidden="true"
          className="size-4.5 shrink-0 text-icon"
          weight="bold"
        />
        <HeaderBar.Title className="text-title">{title}</HeaderBar.Title>
        {children}
      </HeaderBar>
      {tabs}
    </>
  );
}
