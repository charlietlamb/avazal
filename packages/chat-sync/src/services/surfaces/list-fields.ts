import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { Effect } from "effect";

export const listFields = (
  chat: Pick<ChatSession, "taskFields" | "tasks">,
  fileId: ExternalId
) =>
  chat.taskFields === undefined
    ? Effect.map(chat.tasks(fileId), (content) => content.fields)
    : chat.taskFields(fileId);
