import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  type ActionItem,
  menuActions,
  menuThreads,
  type ThreadItem,
} from "@/mail/command-menu-items";
import { useInboxThreads } from "@/mail/command-menu-threads";
import { mailClient, viewThreadsQuery } from "@/mail/mail-queries";
import { useLeaveCompose } from "@/mail/use-leave-compose";
import { useMailRoute } from "@/mail/use-mail-route";
import { useMailUi } from "@/mail/use-mail-ui";
import { useResolveThread } from "@/mail/use-resolve-thread";
import { useRunCommand } from "@/mail/use-run-command";

export function useCommandMenu() {
  const { state, dispatch } = useMailUi();
  const run = useRunCommand();
  const navigate = useNavigate();
  const leaveCompose = useLeaveCompose();
  const route = useMailRoute();
  const { data: viewThreads = [] } = useQuery(viewThreadsQuery(route.view));
  const { target, resolve } = useResolveThread({
    route,
    threads: viewThreads,
  });
  const open = state.overlay === "menu";
  const groups = useInboxThreads(open);
  const now = mailClient.now();

  const close = () => dispatch({ type: "overlay", overlay: "none" });

  const runAction = ({ effect }: ActionItem) => {
    close();
    if (effect.kind === "command") {
      run(effect.id);
      return;
    }
    resolve((client, id) => client.remind(id, effect.at));
  };

  const openThread = (item: ThreadItem) => {
    close();
    leaveCompose();
    navigate({
      to: "/mail/$view/$threadId",
      params: { view: item.view, threadId: item.threadId },
    });
  };

  return {
    open,
    close,
    actions: menuActions({ hasThread: target !== null, now }),
    threads: menuThreads(groups, mailClient.self, now),
    runAction,
    openThread,
  };
}
