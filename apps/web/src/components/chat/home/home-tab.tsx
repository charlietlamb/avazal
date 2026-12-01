import { Badge } from "@avazal/ui/components/badge/badge";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { cn } from "@avazal/ui/lib/utils";
import type { Icon } from "@phosphor-icons/react";
import type { ReactElement, ReactNode } from "react";

const countText = (count: number | null): string =>
  count === null || count === 0
    ? ""
    : String(Math.min(count, 99)) + (count > 99 ? "+" : "");

export function HomeTab({
  active,
  className,
  children,
  count,
  countClassName,
  icon,
  link,
  unseen = null,
}: {
  readonly active: boolean;
  readonly children: ReactNode;
  readonly className?: string;
  readonly count?: number | null;
  readonly countClassName?: string;
  readonly icon?: Icon;
  readonly link: ReactElement;
  readonly unseen?: number | null;
}) {
  const marked = unseen !== null && unseen > 0;
  return (
    <Tabs.Tab
      active={active}
      className={cn("relative", className)}
      render={link}
    >
      {icon === undefined ? null : <Tabs.Icon icon={icon} />}
      <Tabs.Label>{children}</Tabs.Label>
      {count === undefined ? null : (
        <Tabs.Count
          className={cn("w-5 shrink-0 truncate text-right", countClassName)}
        >
          {countText(count)}
        </Tabs.Count>
      )}
      {marked ? (
        <>
          <Badge className="absolute top-2 -right-1.75" variant="dot" />
          <span className="sr-only">, {unseen} new</span>
        </>
      ) : null}
    </Tabs.Tab>
  );
}
