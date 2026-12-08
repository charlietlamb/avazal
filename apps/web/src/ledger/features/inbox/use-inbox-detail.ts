import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { chainLinks } from "@/ledger/features/chains/chain-links";
import { useInboxMark } from "@/ledger/features/inbox/use-inbox-mark";
import { useInboxSeen } from "@/ledger/features/inbox/use-inbox-seen";
import { useKeyMap } from "@/ledger/lib/use-key-map";
import { inboxItemOptions } from "@/ledger/queries/inbox-queries";

export type InboxTab = "activity" | "thread" | "linked" | "files";

export function useInboxDetail(ask: string) {
  const { data: view } = useSuspenseQuery(inboxItemOptions(ask));
  const [tab, setTab] = useState<InboxTab>("activity");
  const markAsk = useInboxMark(ask);
  const { openUrl, reason, stage } = view.item;
  const mark = reason === "approval" ? undefined : markAsk;
  const done =
    stage === "done" || mark === undefined
      ? undefined
      : () => mark({ mark: "done" });
  const openSource =
    openUrl === undefined
      ? undefined
      : () => window.open(openUrl, "_blank", "noopener");
  useInboxSeen(view);
  useKeyMap({ e: done, "mod+enter": openSource });
  const counts = {
    activity: undefined,
    thread: view.thread.length,
    linked: chainLinks(view.linked).length,
    files: view.files.length,
  };
  return { view, tab, setTab, counts, mark, done };
}
