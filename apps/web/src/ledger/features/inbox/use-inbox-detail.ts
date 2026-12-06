import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useInboxMark } from "@/ledger/features/inbox/use-inbox-mark";
import { useInboxSeen } from "@/ledger/features/inbox/use-inbox-seen";
import { useKeyMap } from "@/ledger/lib/use-key-map";
import { inboxItemOptions } from "@/ledger/queries/inbox-queries";

export const INBOX_TABS = ["activity", "thread", "linked", "files"] as const;

export type InboxTab = (typeof INBOX_TABS)[number];

export function useInboxDetail(ask: string) {
  const { data: view } = useSuspenseQuery(inboxItemOptions(ask));
  const [tab, setTab] = useState<InboxTab>("activity");
  const mark = useInboxMark();
  const { openUrl, stage } = view.item;
  const done =
    stage === "done" ? undefined : () => mark(view, { mark: "done" });
  const openSource =
    openUrl === undefined
      ? undefined
      : () => window.open(openUrl, "_blank", "noopener");
  useInboxSeen(view);
  useKeyMap({ e: done, "mod+enter": openSource });
  return { view, tab, setTab, mark, done, openSource };
}
