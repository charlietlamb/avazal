import type { ThreadDetail } from "@avazal/schema/mail-ai";
import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import { useNavigate } from "@tanstack/react-router";
import { useToggleTheme } from "@/lib/use-toggle-theme";
import { canRequestDraft, draftView } from "@/mail/draft-view";
import type { CommandId } from "@/mail/keymap";
import { useMailActions } from "@/mail/mail-actions";
import { type MailTarget, useMailNavigate } from "@/mail/mail-navigation";
import { useMailRoute } from "@/mail/mail-route";
import {
  actionTarget,
  focused,
  step,
  successor,
} from "@/mail/thread-navigation";
import { useMailUi } from "@/mail/use-mail-ui";

interface Identified {
  readonly id: string;
}

const revealRow = (id: string | null) => {
  if (id === null) {
    return;
  }
  document
    .querySelector(`[data-thread="${CSS.escape(id)}"]`)
    ?.scrollIntoView({ block: "nearest" });
};

export function useMailCommands({
  detail,
  threads,
}: {
  readonly detail: ThreadDetail | null;
  readonly threads: readonly Identified[];
}): (id: CommandId) => void {
  const route = useMailRoute();
  const navigate = useMailNavigate();
  const navigateTo = useNavigate();
  const { state, dispatch, editor } = useMailUi();
  const { toggleSidebar } = useSidebar();
  const { toggle: toggleTheme } = useToggleTheme();
  const { archive, drafts } = useMailActions();
  const { threadId } = route;

  const point = (id: string | null) => {
    dispatch({ type: "cursor", id });
    revealRow(id);
  };

  const open = (id: string | null) => {
    if (id === null) {
      return;
    }
    point(id);
    navigate({ thread: id });
  };

  const move = (delta: 1 | -1) => {
    const next = step(threads, threadId ?? state.cursor, delta);
    if (threadId) {
      open(next);
      return;
    }
    point(next);
  };

  const go = (target: MailTarget) => {
    dispatch({ type: "cursor", id: null });
    navigate(target);
  };

  const markDone = () => {
    const target = actionTarget(threadId, threads, state.cursor);
    if (target === null) {
      return;
    }
    const next = successor(threads, target);
    archive(target);
    point(next);
    if (threadId) {
      navigate({ thread: next ?? undefined });
    }
  };

  const focusDraft = () => {
    if (editor.current) {
      editor.current.focus();
      return;
    }
    if (detail === null) {
      return;
    }
    const requested = drafts.requests[detail.thread.id];
    if (canRequestDraft(draftView(detail, requested, new Date()))) {
      drafts.request(detail);
    }
  };

  const commands: Record<CommandId, () => void> = {
    "menu.close": () => dispatch({ type: "overlay", overlay: "none" }),
    "help.close": () => dispatch({ type: "overlay", overlay: "none" }),
    "menu.toggle": () => dispatch({ type: "toggleOverlay", overlay: "menu" }),
    "help.toggle": () => dispatch({ type: "toggleOverlay", overlay: "help" }),
    "thread.close": () => {
      point(threadId);
      navigate({ thread: undefined });
    },
    "thread.next": () => move(1),
    "thread.prev": () => move(-1),
    "thread.open": () => open(focused(threads, state.cursor)),
    "go.inbox": () => go({ tab: "needs_reply" }),
    "go.waiting": () => go({ tab: "waiting" }),
    "go.updates": () => go({ tab: "updates" }),
    "go.other": () => go({ tab: "other" }),
    "go.drafts": () => go({ folder: "drafts" }),
    "thread.done": markDone,
    "draft.focus": focusDraft,
    "draft.send": () => editor.current?.send(),
    "sidebar.toggle": toggleSidebar,
    "list.toggle": () => dispatch({ type: "toggleList" }),
    "settings.open": () => navigateTo({ to: "/settings" }),
    "theme.toggle": toggleTheme,
  };

  return (id) => commands[id]();
}
