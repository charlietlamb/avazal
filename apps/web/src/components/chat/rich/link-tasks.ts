import type { ConversationId } from "@avazal/schema/chat/ids";
import type { TaskPreview } from "@avazal/schema/chat/messages/message";
import { createContext, use } from "react";

export interface LinkTasksValue {
  readonly conversation: ConversationId;
  readonly previews: ReadonlyMap<string, TaskPreview>;
}

export const LinkTasks = createContext<LinkTasksValue | null>(null);

export const useLinkTask = (url: string) => {
  const value = use(LinkTasks);
  const preview = value?.previews.get(url);
  return value === null || preview === undefined
    ? null
    : { conversation: value.conversation, preview };
};
