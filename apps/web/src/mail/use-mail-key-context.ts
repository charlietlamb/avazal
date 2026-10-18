import { useQuery } from "@tanstack/react-query";
import type { KeyContext } from "@/mail/keymap";
import {
  mailClient,
  openThreadQuery,
  viewThreadsQuery,
} from "@/mail/mail-queries";
import { isDraftStale } from "@/mail/thread";
import { useMailRoute } from "@/mail/use-mail-route";
import { useMailUi } from "@/mail/use-mail-ui";

export function useMailKeyContext() {
  const route = useMailRoute();
  const { state } = useMailUi();
  const { data: threads = [] } = useQuery(viewThreadsQuery(route.view));
  const { data: thread } = useQuery(openThreadQuery(route.threadId));
  const context: Omit<KeyContext, "typing"> = {
    composing: route.composing,
    threadOpen: route.threadId !== null,
    menuOpen: state.overlay === "menu",
    helpOpen: state.overlay === "help",
    draftStale: thread ? isDraftStale(thread, mailClient.self) : false,
  };
  return { context, route, threads };
}
