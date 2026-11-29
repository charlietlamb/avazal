import { useInfiniteQuery } from "@tanstack/react-query";
import type { ChatView } from "@/chat/view/chat-view";
import { owedItems } from "@/components/chat/owed/owed-cache";
import { OwedIcon } from "@/components/chat/owed/owed-icon";
import { owedQuery } from "@/components/chat/owed/owed-queries";
import { SidebarNavRow } from "@/components/chat/sidebar/sidebar-nav-row";

export function OwedNavRow({ view }: { readonly view: ChatView }) {
  const query = useInfiniteQuery(owedQuery());
  return (
    <SidebarNavRow
      active={view.kind === "owed"}
      count={owedItems(query.data).length}
      icon={<OwedIcon />}
      label="Owed"
      to={{ kind: "owed" }}
    />
  );
}
