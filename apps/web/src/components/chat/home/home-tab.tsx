import { Tabs } from "@avazal/ui/components/tabs/tabs";
import type { ReactNode } from "react";
import type { ChatView } from "@/chat/view/chat-view";
import { ChatLink } from "@/components/chat/chat-link";

const countText = (count: number | null | undefined): string | null =>
  count == null || count === 0
    ? null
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
  const shown = countText(count);
  return (
    <Tabs.Tab active={active} render={<ChatLink to={to} />}>
      <Tabs.Label>{children}</Tabs.Label>
      {shown === null ? null : <Tabs.Count>{shown}</Tabs.Count>}
    </Tabs.Tab>
  );
}
