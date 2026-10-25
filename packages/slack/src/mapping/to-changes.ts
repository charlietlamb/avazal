import type { ChatChange } from "@avazal/chat/changes";
import type { ChatFollowUp } from "@avazal/chat/chat-provider";
import type { ExternalId } from "@avazal/schema/chat-ids";
import type { EventCallback } from "../schemas/events";
import { CONVERSATION_EVENTS } from "./conversation-events";
import { type EventHandler, ignored } from "./event-handler";
import { messageEvent } from "./message-events";
import { PIN_EVENTS } from "./pin-events";
import { REACTION_EVENTS } from "./reaction-events";
import { WORKSPACE_EVENTS } from "./workspace-events";

export interface EventContext {
  readonly authorizedMemberIds: readonly ExternalId[];
  readonly teamId: ExternalId;
}

export interface MappedEvent {
  readonly changes: readonly ChatChange[];
  readonly followUps: readonly ChatFollowUp[];
}

const HANDLERS: Readonly<Record<string, EventHandler>> = {
  message: messageEvent,
  file_shared: ignored,
  file_change: ignored,
  team_rename: ignored,
  team_domain_change: ignored,
  ...REACTION_EVENTS,
  ...PIN_EVENTS,
  ...CONVERSATION_EVENTS,
  ...WORKSPACE_EVENTS,
};

export const eventChanges = (
  event: EventCallback["event"],
  context: EventContext
): MappedEvent => (HANDLERS[event.type] ?? ignored)(event, context);
