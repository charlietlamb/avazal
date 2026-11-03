import { useQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { Schema } from "effect";
import { useEffect, useRef } from "react";
import { speakerOf } from "@/chat/chat-directory";
import { showChatReminder } from "@/chat/chat-toasts";
import { chatViewLink } from "@/chat/chat-view-link";
import { dueReminders, reminderId } from "@/chat/later-reminders";
import { laterPreview } from "@/chat/later-view";
import { chatNotifier } from "@/chat/notify";
import { useSavedBackend } from "@/chat/saved-backend";
import { laterQuery } from "@/chat/saved-queries";
import { useChatPreferences } from "@/chat/use-chat-preferences";
import { useChatDirectory } from "@/components/chat/chat-context";
import { storedSchema } from "@/lib/stored-schema";

const CHECK_MS = 15_000;
const FIRED_KEY = "avazal:chat-reminders-fired";
const FIRED_LIMIT = 200;

const firedStore = storedSchema(FIRED_KEY, Schema.Array(Schema.String), []);

export function useLaterReminders() {
  const backend = useSavedBackend();
  const router = useRouter();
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
      fired.current ??= new Set(firedStore.read());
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
        const link = chatViewLink(router, {
          kind: "conversation",
          conversationId: item.conversationId,
          threadId: null,
        });
        const notifier = chatNotifier();
        if (
          current.preferences.desktopNotifications &&
          notifier.permission() === "granted"
        ) {
          notifier.show(
            { id: reminderId(item), path: link.path, title, body },
            link.open
          );
        } else {
          showChatReminder(reminderId(item), author, body, link.open);
        }
      }
      firedStore.write([...fired.current].slice(-FIRED_LIMIT));
    };
    check();
    const timer = setInterval(check, CHECK_MS);
    return () => clearInterval(timer);
  }, [router]);
}
