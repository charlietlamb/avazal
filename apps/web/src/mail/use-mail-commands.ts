import type { ThreadDetail } from "@avazal/schema/mail-ai";
import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import { useNavigate } from "@tanstack/react-router";
import { useToggleTheme } from "@/lib/use-toggle-theme";
import { canRequestDraft, draftView } from "@/mail/draft-view";
import type { CommandId } from "@/mail/keymap";
import { type ListEntry, threadTarget } from "@/mail/list-entries";
import { useMailActions } from "@/mail/mail-actions";
import { type MailTarget, useMailNavigate } from "@/mail/mail-navigation";
import { useMailRoute } from "@/mail/mail-route";
import { focused, step, successor } from "@/mail/thread-navigation";
import { useMailUi } from "@/mail/use-mail-ui";

const revealRow = (id: string | null) => {
  if (id === null) {
    return;
  }
  const row = document.querySelector<HTMLElement>(
    `[data-thread="${CSS.escape(id)}"]`
  );
  row?.focus({ preventScroll: true });
  row?.scrollIntoView({ block: "nearest" });
};

export function useMailCommands({
  detail,
  entries,
}: {
  readonly detail: ThreadDetail | null;
  readonly entries: readonly ListEntry[];
}): (id: CommandId) => void {
  const route = useMailRoute();
  const navigate = useMailNavigate();
  const navigateTo = useNavigate();
  const { state, dispatch, editor } = useMailUi();
  const { toggleSidebar } = useSidebar();
  const { toggle: toggleTheme } = useToggleTheme();
  const { archive, drafts } = useMailActions();
  const { compose, threadId } = route;

  const point = (id: string | null) => {
    dispatch({ type: "cursor", id });
    revealRow(id);
  };

  const open = (id: string | null) => {
    if (id === null) {
      return;
    }
    point(id);
    navigate(
      entries.find((entry) => entry.id === id)?.target ?? { thread: id }
    );
  };

  const move = (delta: 1 | -1) => {
    const next = step(entries, threadId ?? state.cursor, delta);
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
    const target = threadTarget(entries, threadId, state.cursor);
    if (target === null) {
      return;
    }
    const next = successor(entries, target);
    archive(target);
    point(next);
    if (threadId === null) {
      return;
    }
    const entry = entries.find((candidate) => candidate.id === next);
    navigate(entry?.target ?? { thread: undefined });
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
    "compose.open": () => {
      dispatch({ type: "composeStarted" });
      navigate({ compose: "new" });
    },
    "compose.close": () => {
      point(compose === "new" ? null : compose);
      navigate({ compose: undefined });
    },
    "thread.next": () => move(1),
    "thread.prev": () => move(-1),
    "thread.open": () => open(focused(entries, state.cursor)),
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
