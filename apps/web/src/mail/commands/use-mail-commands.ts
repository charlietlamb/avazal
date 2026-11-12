import type { ThreadDetail } from "@avazal/schema/mail/ai";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  closeCommandMenu,
  toggleCommandMenu,
} from "@/command-menu/command-menu-state";
import { useToggleTheme } from "@/lib/use-toggle-theme";
import {
  type CommandId,
  isSpaceCommandId,
  type SpaceCommandId,
} from "@/mail/commands/keymap";
import { useForwardMessage } from "@/mail/compose/use-forward-message";
import { prefetchTarget } from "@/mail/data/mail-prefetch";
import { canAskForReply, draftView } from "@/mail/drafts/draft-view";
import { sectionOf } from "@/mail/inbox/section-tabs";
import { type ListEntry, threadTarget } from "@/mail/list/list-entries";
import type { OpenIntent } from "@/mail/reader/read-marker";
import { revealRow } from "@/mail/reader/reveal-row";
import { useReaderCommands } from "@/mail/reader/use-reader-commands";
import { type MailTarget, useMailNavigate } from "@/mail/state/mail-navigation";
import { useMailRoute } from "@/mail/state/mail-route";
import { SCHEDULED_VIEW } from "@/mail/state/mail-view";
import { returnToList } from "@/mail/state/use-mail-tabs";
import { useDraftEditor, useMailUiStore } from "@/mail/state/use-mail-ui";
import { useMailActions } from "@/mail/threads/mail-actions";
import { focused, step, successor } from "@/mail/threads/thread-navigation";
import { useDoneToast } from "@/mail/toasts/use-done-toast";
import { usePaneId } from "@/panes/pane-context";
import { stepTab } from "@/tabs/bar/tab-list";
import { useOpenTab } from "@/tabs/navigation/use-open-tab";
import { forgetTab, openTabs, replaceTabOnOpen } from "@/tabs/store/tab-store";

/* "menu" when a desktop menu item (⌘W) sent the command rather than a key. */
export type CommandVia = "menu";

export function useMailCommands({
  detail,
  entries,
}: {
  readonly detail: ThreadDetail | null;
  readonly entries: readonly ListEntry[];
}): (id: CommandId, via?: CommandVia) => void {
  const route = useMailRoute();
  const navigate = useMailNavigate();
  const navigateTo = useNavigate();
  const queryClient = useQueryClient();
  const store = useMailUiStore();
  const { dispatch } = store;
  const editor = useDraftEditor();
  const cursor = () => store.getState().cursor;
  const { toggle: toggleTheme } = useToggleTheme();
  const { act, drafts, undoSend } = useMailActions();
  const forward = useForwardMessage();
  const readerCommands = useReaderCommands();
  const doneWithUndo = useDoneToast();
  const openTab = useOpenTab();
  const { compose, threadId } = route;
  /* Mail inside a split pane keeps to its pane and leaves the tab bar alone. */
  const pane = usePaneId();
  const swapTab = (from: string, to: string | null) => {
    if (pane === null) {
      replaceTabOnOpen(from, to);
    }
  };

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
      swapTab(threadId, next);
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
    swapTab(threadId, next);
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

  const commands: Record<SpaceCommandId, (via?: CommandVia) => void> = {
    ...readerCommands,
    "menu.close": closeCommandMenu,
    "help.close": () => dispatch({ type: "overlay", overlay: "none" }),
    "menu.toggle": toggleCommandMenu,
    "help.toggle": () => dispatch({ type: "toggleOverlay", overlay: "help" }),
    /* Esc goes back to the list in the same tab; ⌘W from the menu closes it. */
    "thread.close": (via) => {
      if (threadId !== null && pane === null) {
        if (via === "menu") {
          forgetTab(threadId);
        } else {
          returnToList(threadId, route.view);
        }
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
    "pane.toggle": () => dispatch({ type: "togglePane" }),
    "settings.open": () => navigateTo({ to: "/settings" }),
    "theme.toggle": toggleTheme,
  };

  return (id, via) => {
    if (isSpaceCommandId(id)) {
      commands[id](via);
    }
  };
}
