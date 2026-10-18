import type { Thread, ThreadId } from "@avazal/schema/mail";
import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import { useNavigate } from "@tanstack/react-router";
import { useToggleTheme } from "@/lib/use-toggle-theme";
import type { CommandId } from "@/mail/keymap";
import type { MailClient } from "@/mail/mail-client";
import { tomorrowMorning } from "@/mail/mail-time";
import { focused, step, successor } from "@/mail/thread-navigation";
import { useLeaveCompose } from "@/mail/use-leave-compose";
import { useMailMutation } from "@/mail/use-mail-mutation";
import type { MailRoute } from "@/mail/use-mail-route";
import { useMailUi } from "@/mail/use-mail-ui";
import type { ViewId } from "@/mail/views";

export function useMailCommands({
  route,
  threads,
}: {
  readonly route: MailRoute;
  readonly threads: readonly Thread[];
}): (id: CommandId) => void {
  const navigate = useNavigate();
  const { state, dispatch, editor } = useMailUi();
  const { toggle: toggleTheme } = useToggleTheme();
  const { toggleSidebar } = useSidebar();
  const { mutate, runAsync } = useMailMutation();
  const leaveCompose = useLeaveCompose();
  const { view, threadId } = route;

  const showView = (target: ViewId) =>
    navigate({ to: "/mail/$view", params: { view: target } });

  const goTo = (target: ViewId) => {
    leaveCompose();
    showView(target);
  };

  const open = (target: ThreadId | null) => {
    dispatch({ type: "cursor", threadId: target });
    if (target) {
      leaveCompose();
      navigate({
        to: "/mail/$view/$threadId",
        params: { view, threadId: target },
      });
    }
  };

  const move = (delta: 1 | -1) => {
    const next = step(threads, threadId ?? state.cursor, delta);
    if (threadId) {
      open(next);
      return;
    }
    dispatch({ type: "cursor", threadId: next });
  };

  const resolveAndAdvance = (
    run: (client: MailClient, id: ThreadId) => Promise<unknown>
  ) => {
    if (!threadId) {
      return;
    }
    const next = successor(threads, threadId);
    mutate((client) => run(client, threadId));
    if (next) {
      open(next);
      return;
    }
    goTo(view);
  };

  const startCompose = async () => {
    leaveCompose();
    const draft = await runAsync((client) => client.startCompose());
    navigate({
      to: "/mail/$view/compose",
      params: { view },
      search: { draft: draft.id },
    });
  };

  const rewrite = async () => {
    const handle = editor.current;
    if (!handle) {
      return;
    }
    const rewritten = await runAsync((client) =>
      client.finishInMyVoice(handle.getBody())
    );
    handle.setBody(rewritten);
  };

  const send = () => {
    editor.current?.flush();
    if (route.composing && route.draftId) {
      const draftId = route.draftId;
      mutate((client) => client.sendCompose(draftId));
      showView(view);
      return;
    }
    resolveAndAdvance((client, id) => client.send(id));
  };

  const commands: Record<CommandId, () => unknown> = {
    "menu.close": () => dispatch({ type: "overlay", overlay: "none" }),
    "help.close": () => dispatch({ type: "overlay", overlay: "none" }),
    "menu.toggle": () => dispatch({ type: "toggleOverlay", overlay: "menu" }),
    "help.toggle": () => dispatch({ type: "toggleOverlay", overlay: "help" }),
    "compose.close": () => goTo(view),
    "thread.close": () => goTo(view),
    "thread.next": () => move(1),
    "thread.prev": () => move(-1),
    "thread.open": () => open(focused(threads, state.cursor)),
    "go.inbox": () => goTo("needs-reply"),
    "go.waiting": () => goTo("waiting"),
    "go.updates": () => goTo("updates"),
    "thread.done": () => resolveAndAdvance((client, id) => client.markDone(id)),
    "thread.remind": () =>
      resolveAndAdvance((client, id) =>
        client.remind(id, tomorrowMorning(client.now()))
      ),
    "thread.expand": () => threadId && dispatch({ type: "expand", threadId }),
    "draft.focus": () => editor.current?.focus(),
    "compose.open": startCompose,
    "draft.send": send,
    "draft.rewrite": rewrite,
    "sidebar.toggle": toggleSidebar,
    "list.toggle": () => dispatch({ type: "toggleList" }),
    "settings.open": () => {
      leaveCompose();
      navigate({ to: "/settings" });
    },
    "theme.toggle": toggleTheme,
  };

  return (id) => {
    commands[id]();
  };
}
