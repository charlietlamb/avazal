import type { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { toast } from "@avazal/ui/components/toast/show-toast";
import type { ChatData } from "@/chat/data/chat-data";
import type { MessageActions } from "@/chat/messages/message-mutations";
import {
  EMPTY_MESSAGE_UI,
  type MessageOverlay,
  type MessageUi,
} from "@/chat/messages/message-ui-store";
import { pending } from "@/components/dev/settle";

const CHAT_MESSAGE_SCENES = [
  "hover",
  "menu",
  "picker",
  "edit",
  "delete",
  "forward",
  "reminder",
  "agent",
  "agents",
  "typing",
  "typing-many",
  "typing-cycle",
] as const;
export type ChatMessageScene = (typeof CHAT_MESSAGE_SCENES)[number];

export const isChatMessageScene = (value: unknown): value is ChatMessageScene =>
  CHAT_MESSAGE_SCENES.some((scene) => scene === value);

const OWN_SCENES: ReadonlySet<ChatMessageScene> = new Set([
  "menu",
  "edit",
  "delete",
]);

const SCENES_WITH_A_MESSAGE: ReadonlySet<ChatMessageScene> = new Set([
  "hover",
  "menu",
  "picker",
  "edit",
  "delete",
  "forward",
]);

const OVERLAY: Partial<Record<ChatMessageScene, MessageOverlay>> = {
  menu: "menu",
  picker: "picker",
  delete: "delete",
  forward: "forward",
};

const authoredBy = (message: ChatMessage, memberId: ExternalId | null) =>
  message.author._tag === "Member" && message.author.memberId === memberId;

const sceneMessage = (data: ChatData, own: boolean) => {
  const me = data.connection.data?.account.memberId ?? null;
  const messages = data.messages.data?.messages ?? [];
  return messages.find(
    (message) =>
      message.kind === "message" &&
      message.reactions.length > 0 &&
      authoredBy(message, me) === own
  );
};

export const sceneUi = (
  data: ChatData,
  scene: ChatMessageScene | null
): MessageUi => {
  const message =
    scene === null || !SCENES_WITH_A_MESSAGE.has(scene)
      ? undefined
      : sceneMessage(data, OWN_SCENES.has(scene));
  if (scene === null || message === undefined) {
    return EMPTY_MESSAGE_UI;
  }
  const target = { message, place: "stream" as const };
  const overlay = OVERLAY[scene];
  if (scene === "edit") {
    return { ...EMPTY_MESSAGE_UI, editing: target };
  }
  return overlay === undefined
    ? { ...EMPTY_MESSAGE_UI, hovered: target }
    : { ...EMPTY_MESSAGE_UI, active: { ...target, overlay } };
};

const noop = () => undefined;

export const PREVIEW_ACTIONS: MessageActions = {
  copyLink: (message) =>
    toast.success({ id: `dev-link:${message.id}`, title: "Link copied" }),
  copyText: (message) =>
    toast.success({ id: `dev-text:${message.id}`, title: "Text copied" }),
  edit: () => Promise.resolve(),
  forward: () => Promise.resolve(),
  markRead: () => Promise.resolve(true),
  markUnread: noop,
  openInProvider: noop,
  pin: noop,
  react: noop,
  remove: noop,
  runAction: (_, action) => {
    if (action.actionId === "preview_pending") {
      return pending();
    }
    return action.actionId === "preview_fail"
      ? Promise.reject(new Error("preview"))
      : Promise.resolve();
  },
};
