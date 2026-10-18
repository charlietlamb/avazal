import type { Thread, ThreadId } from "@avazal/schema/mail";
import { useNavigate } from "@tanstack/react-router";
import type { MailClient } from "@/mail/mail-client";
import { actionTarget, successor } from "@/mail/thread-navigation";
import { useMailMutation } from "@/mail/use-mail-mutation";
import type { MailRoute } from "@/mail/use-mail-route";
import { useMailUi } from "@/mail/use-mail-ui";

export type ThreadRun = (client: MailClient, id: ThreadId) => Promise<unknown>;

export function useResolveThread({
  route,
  threads,
}: {
  readonly route: MailRoute;
  readonly threads: readonly Thread[];
}) {
  const navigate = useNavigate();
  const { state, dispatch } = useMailUi();
  const { mutate } = useMailMutation();
  const { view, threadId } = route;
  const target = actionTarget(threadId, threads, state.cursor);

  const resolve = (run: ThreadRun) => {
    if (!target) {
      return;
    }
    const next = successor(threads, target);
    mutate((client) => run(client, target));
    dispatch({ type: "cursor", threadId: next });
    if (!threadId) {
      return;
    }
    if (next) {
      navigate({
        to: "/mail/$view/$threadId",
        params: { view, threadId: next },
      });
      return;
    }
    navigate({ to: "/mail/$view", params: { view } });
  };

  return { target, resolve };
}
