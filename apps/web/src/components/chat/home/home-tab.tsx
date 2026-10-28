import { Tabs } from "@avazal/ui/components/tabs";
import type { ReactNode } from "react";
import type { ChatView } from "@/chat/chat-view";
import { ChatLink } from "@/components/chat/chat-link";

const countText = (count: number | null): string =>
  count === null || count === 0
    ? ""
    : String(Math.min(count, 99)) + (count > 99 ? "+" : "");

export function HomeTab({
  active,
  children,
  count,
  to,
}: {
  readonly active: boolean;
  readonly children: ReactNode;
  readonly count?: number | null;
  readonly to: ChatView;
}) {
  return (
    <Tabs.Tab active={active} render={<ChatLink to={to} />}>
      {children}
      {count === undefined ? null : (
        <Tabs.Count className="w-5 shrink-0 truncate text-right">
          {countText(count)}
        </Tabs.Count>
      )}
    </Tabs.Tab>
  );
}
