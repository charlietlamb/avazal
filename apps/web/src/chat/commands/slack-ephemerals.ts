import type { ExternalId } from "@avazal/schema/chat/ids";
import type {
  SlackEphemeral,
  SlackEphemeralEvent,
} from "@avazal/schema/desktop/slack/slack-command-requests";
import { useSyncExternalStore } from "react";
import { desktop } from "@/lib/desktop/desktop";

interface EphemeralPlace {
  readonly conversationId: ExternalId;
  readonly threadRootId: ExternalId | null;
  readonly workspaceId: string;
}

type Removal = Extract<SlackEphemeralEvent, { readonly _tag: "Removed" }>;

const NONE: readonly SlackEphemeral[] = [];
let shown = NONE;
const listeners = new Set<() => void>();
let feeding = false;

const set = (next: readonly SlackEphemeral[]) => {
  shown = next;
  for (const listener of listeners) {
    listener();
  }
};

const isMessage = (ephemeral: SlackEphemeral, target: Omit<Removal, "_tag">) =>
  ephemeral.workspaceId === target.workspaceId &&
  ephemeral.conversationId === target.conversationId &&
  ephemeral.message.id === target.messageId;

/* Slack replaces a private message in place, so a newer one keeps the older one's spot. */
export const showEphemeral = (ephemeral: SlackEphemeral) => {
  const target = { ...ephemeral, messageId: ephemeral.message.id };
  set(
    shown.some((item) => isMessage(item, target))
      ? shown.map((item) => (isMessage(item, target) ? ephemeral : item))
      : [...shown, ephemeral]
  );
};

export const dismissEphemeral = (ephemeral: SlackEphemeral) =>
  set(
    shown.filter(
      (item) =>
        !isMessage(item, { ...ephemeral, messageId: ephemeral.message.id })
    )
  );

const apply = (event: SlackEphemeralEvent) => {
  if (event._tag === "Shown") {
    showEphemeral(event);
    return;
  }
  set(shown.filter((item) => !isMessage(item, event)));
};

const subscribe = (listener: () => void) => {
  if (!feeding && desktop !== null) {
    feeding = true;
    desktop.on("slackEphemeral", apply);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function useEphemerals(place: EphemeralPlace) {
  const all = useSyncExternalStore(
    subscribe,
    () => shown,
    () => NONE
  );
  return all.filter(
    (item) =>
      item.workspaceId === place.workspaceId &&
      item.conversationId === place.conversationId &&
      item.threadRootId === place.threadRootId
  );
}
