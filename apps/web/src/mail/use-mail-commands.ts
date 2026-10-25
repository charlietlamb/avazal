import type { ThreadDetail } from "@avazal/schema/mail-ai";
import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  closeCommandMenu,
  toggleCommandMenu,
} from "@/command-menu/command-menu-state";
import { useToggleTheme } from "@/lib/use-toggle-theme";
import { canAskForReply, draftView } from "@/mail/draft-view";
import type { CommandId } from "@/mail/keymap";
import { type ListEntry, threadTarget } from "@/mail/list-entries";
import { useMailActions } from "@/mail/mail-actions";
import { type MailTarget, useMailNavigate } from "@/mail/mail-navigation";
import { prefetchTarget } from "@/mail/mail-prefetch";
import { useMailRoute } from "@/mail/mail-route";
import { SCHEDULED_VIEW } from "@/mail/mail-view";
import type { OpenIntent } from "@/mail/read-marker";
import { revealRow } from "@/mail/reveal-row";
import { sectionOf } from "@/mail/section-tabs";
import { focused, step, successor } from "@/mail/thread-navigation";
import { stepTab } from "@/mail/thread-tabs";
import { useDoneToast } from "@/mail/use-done-toast";
import { useForwardMessage } from "@/mail/use-forward-message";
import { useDraftEditor, useMailUiStore } from "@/mail/use-mail-ui";
import { useOpenTab } from "@/mail/use-open-tab";
import { useReaderCommands } from "@/mail/use-reader-commands";
import { forgetTab, openTabs, replaceTabOnOpen } from "@/mail/use-thread-tabs";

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
  const queryClient = useQueryClient();
  const store = useMailUiStore();
  const { dispatch } = store;
  const editor = useDraftEditor();
  const cursor = () => store.getState().cursor;
  const { toggleSidebar } = useSidebar();
  const { toggle: toggleTheme } = useToggleTheme();
  const { act, drafts, undoSend } = useMailActions();
  const forward = useForwardMessage();
  const readerCommands = useReaderCommands();
  const doneWithUndo = useDoneToast();
  const openTab = useOpenTab();
  const { compose, threadId } = route;

  const point = (id: string | null) => {
    dispatch({ type: "cursor", id });
    revealRow(id);
    const entry = entries.find((candidate) => candidate.id === id);
    if (entry) {
      prefetchTarget(queryClient, entry.target);
    }
  };

  const open = (id: string | null, intent: OpenIntent) => {
    if (id === null) {
      return;
    }
    dispatch({ type: "opening", id, intent });
    point(id);
    navigate(
      entries.find((entry) => entry.id === id)?.target ?? { thread: id }
    );
  };

  const move = (delta: 1 | -1) => {
    const next = step(entries, threadId ?? cursor(), delta);
    if (threadId) {
      replaceTabOnOpen(threadId, next);
      open(next, "skim");
      return;
    }
    point(next);
  };

  const go = (target: MailTarget) => {
    dispatch({ type: "cursor", id: null });
    navigate(target);
  };

  const switchTab = (delta: 1 | -1) => {
    const next = stepTab(openTabs(), threadId ?? sectionOf(route.view), delta);
    if (next === undefined) {
      return;
    }
    if (next === null && sectionOf(route.view) === null) {
      navigate({ thread: undefined });
      return;
    }
    openTab(next);
  };

  const target = () => {
    const id = threadTarget(entries, threadId, cursor());
    if (id === null && threadId === null) {
      point(focused(entries, cursor()));
    }
    return id;
  };

  const markDone = () => {
    const done = target();
    if (done === null) {
      return;
    }
    const next = successor(entries, done);
    doneWithUndo(done, () => point(done));
    point(next);
    if (threadId === null) {
      return;
    }
    replaceTabOnOpen(threadId, next);
    dispatch({ type: "opening", id: next, intent: "skim" });
    const entry = entries.find((candidate) => candidate.id === next);
    navigate(entry?.target ?? { thread: undefined });
  };

  const markRead = () => {
    const read = target();
    if (read !== null) {
      act(read, "markRead");
    }
  };

  const markUnread = () => {
    const unread = target();
    if (unread === null) {
      return;
    }
    if (unread === threadId) {
      dispatch({ type: "holdUnread", id: unread });
    }
    act(unread, "markUnread");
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
    if (canAskForReply(detail, draftView(detail, requested, new Date()))) {
      drafts.request(detail);
    }
  };

  const commands: Record<CommandId, () => void> = {
    ...readerCommands,
    "menu.close": closeCommandMenu,
    "help.close": () => dispatch({ type: "overlay", overlay: "none" }),
    "menu.toggle": toggleCommandMenu,
    "help.toggle": () => dispatch({ type: "toggleOverlay", overlay: "help" }),
    "thread.close": () => {
      if (threadId !== null) {
        forgetTab(threadId);
      }
      point(threadId);
      dispatch({ type: "opening", id: null, intent: "skim" });
      navigate({ thread: undefined });
    },
    "compose.open": () => {
      dispatch({ type: "composeStarted" });
      navigate({ compose: "new" });
    },
    "compose.close": () => {
      point(compose === "new" ? cursor() : compose);
      navigate({ compose: undefined });
    },
    "thread.next": () => move(1),
    "thread.prev": () => move(-1),
    "tab.next": () => switchTab(1),
    "tab.prev": () => switchTab(-1),
    "thread.open": () => open(focused(entries, cursor()), "explicit"),
    "go.inbox": () => go({ tab: "needs_reply" }),
    "go.waiting": () => go({ tab: "waiting" }),
    "go.updates": () => go({ tab: "updates" }),
    "go.other": () => go({ tab: "other" }),
    "go.drafts": () => go({ folder: "drafts" }),
    "go.scheduled": () => go(SCHEDULED_VIEW),
    "thread.done": markDone,
    "thread.read": markRead,
    "thread.unread": markUnread,
    "draft.focus": focusDraft,
    "draft.leave": () => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    },
    "thread.forward": () => forward(detail),
    "draft.send": () => editor.current?.send(),
    "send.undo": undoSend.run,
    "sidebar.toggle": toggleSidebar,
    "pane.toggle": () => dispatch({ type: "togglePane" }),
    "settings.open": () => navigateTo({ to: "/settings" }),
    "theme.toggle": toggleTheme,
  };

  return (id) => commands[id]();
}
