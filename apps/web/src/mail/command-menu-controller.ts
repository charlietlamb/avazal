import { useNavigate } from "@tanstack/react-router";
import {
  type ActionItem,
  menuActions,
  menuThreads,
  type ThreadItem,
} from "@/mail/command-menu-items";
import { useInboxThreads } from "@/mail/command-menu-threads";
import { mailClient } from "@/mail/mail-queries";
import { useLeaveCompose } from "@/mail/use-leave-compose";
import { useMailMutation } from "@/mail/use-mail-mutation";
import { useMailRoute } from "@/mail/use-mail-route";
import { useMailUi } from "@/mail/use-mail-ui";
import { useRunCommand } from "@/mail/use-run-command";

export function useCommandMenu() {
  const { state, dispatch } = useMailUi();
  const run = useRunCommand();
  const navigate = useNavigate();
  const { mutate } = useMailMutation();
  const leaveCompose = useLeaveCompose();
  const { view, threadId } = useMailRoute();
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
    if (threadId) {
      mutate((client) => client.remind(threadId, effect.at));
      navigate({ to: "/mail/$view", params: { view } });
    }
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
    actions: menuActions({ threadOpen: threadId !== null, now }),
    threads: menuThreads(groups, mailClient.self, now),
    runAction,
    openThread,
  };
}
