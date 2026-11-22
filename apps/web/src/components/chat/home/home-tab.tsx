import { Badge } from "@avazal/ui/components/badge/badge";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import type { Icon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import type { ChatView } from "@/chat/view/chat-view";
import { ChatLink } from "@/components/chat/chat-link";

const countText = (count: number | null): string =>
  count === null || count === 0
    ? ""
    : String(Math.min(count, 99)) + (count > 99 ? "+" : "");

export function HomeTab({
  active,
  children,
  count,
  icon,
  to,
  unseen = null,
}: {
  readonly active: boolean;
  readonly children: ReactNode;
  readonly count?: number | null;
  readonly icon?: Icon;
  readonly to: ChatView;
  readonly unseen?: number | null;
}) {
  const marked = unseen !== null && unseen > 0;
  return (
    <Tabs.Tab
      active={active}
      className={marked ? "relative" : undefined}
      render={<ChatLink to={to} />}
    >
      {icon === undefined ? null : <Tabs.Icon icon={icon} />}
      <Tabs.Label>{children}</Tabs.Label>
      {count === undefined ? null : (
        <Tabs.Count className="w-5 shrink-0 truncate text-right">
          {countText(count)}
        </Tabs.Count>
      )}
      {marked ? (
        <>
          <Badge className="absolute top-2 -right-1.5" variant="dot" />
          <span className="sr-only">, {unseen} new</span>
        </>
      ) : null}
    </Tabs.Tab>
  );
}
