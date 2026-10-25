import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { speakerOf } from "@/chat/chat-directory";
import { showChatNotice } from "@/chat/chat-toasts";
import { patchChatSearch } from "@/chat/chat-view";
import { dueReminders, reminderId } from "@/chat/later-reminders";
import { laterPreview } from "@/chat/later-view";
import { chatNotifier } from "@/chat/notify";
import { useSavedBackend } from "@/chat/saved-backend";
import { laterQuery } from "@/chat/saved-queries";
import { useChatPreferences } from "@/chat/use-chat-preferences";
import { useChatDirectory } from "@/components/chat/chat-context";

const CHECK_MS = 15_000;
const FIRED_KEY = "avazal:chat-reminders-fired";
const FIRED_LIMIT = 200;

const readFired = (): Set<string> => {
  try {
    const raw = localStorage.getItem(FIRED_KEY);
    const parsed: unknown = raw === null ? [] : JSON.parse(raw);
    return new Set(
      Array.isArray(parsed)
        ? parsed.filter((entry): entry is string => typeof entry === "string")
        : []
    );
  } catch {
    return new Set();
  }
};

const writeFired = (fired: ReadonlySet<string>) => {
  try {
    localStorage.setItem(
      FIRED_KEY,
      JSON.stringify([...fired].slice(-FIRED_LIMIT))
    );
  } catch {
    return;
  }
};

export function useLaterReminders() {
  const backend = useSavedBackend();
  const navigate = useNavigate();
  const { members, workspaceId } = useChatDirectory();
  const { preferences } = useChatPreferences();
  const later = useQuery(laterQuery(workspaceId, "in_progress", backend));
  const fired = useRef<Set<string> | null>(null);
  const latest = useRef({
    items: later.data?.items ?? [],
    members,
    preferences,
  });
  latest.current = { items: later.data?.items ?? [], members, preferences };

  useEffect(() => {
    const check = () => {
      fired.current ??= readFired();
      const current = latest.current;
      const due = dueReminders(current.items, new Date(), fired.current);
      if (due.length === 0) {
        return;
      }
      for (const item of due) {
        fired.current.add(reminderId(item));
        const author =
          item.message === null
            ? "a message"
            : speakerOf(item.message.author, current.members).name;
        const title = `Reminder: ${author}`;
        const body = laterPreview(item.message);
        const open = () =>
          navigate({
            to: ".",
            search: patchChatSearch({
              kind: "conversation",
              conversationId: item.conversationId,
              threadId: null,
            }),
          }).catch(() => undefined);
        const notifier = chatNotifier();
        if (
          current.preferences.desktopNotifications &&
          notifier.permission() === "granted"
        ) {
          notifier.show({ id: reminderId(item), title, body }, open);
        } else {
          showChatNotice(reminderId(item), title, body);
        }
      }
      writeFired(fired.current);
    };
    check();
    const timer = setInterval(check, CHECK_MS);
    return () => clearInterval(timer);
  }, [navigate]);
}
