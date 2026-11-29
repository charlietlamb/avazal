import type { ChatChange } from "@avazal/chat/domain/changes";
import type { ChatFollowUp } from "@avazal/chat/ports/chat-provider-types";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { EventCallback } from "../../schemas/events/events";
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
  readonly undecodable?: boolean;
}

const HANDLERS: Readonly<Record<string, EventHandler>> = {
  message: messageEvent,
  app_mention: messageEvent,
  ...REACTION_EVENTS,
  ...PIN_EVENTS,
  ...CONVERSATION_EVENTS,
  ...WORKSPACE_EVENTS,
};

export const eventChanges = (
  event: EventCallback["event"],
  context: EventContext
): MappedEvent => (HANDLERS[event.type] ?? ignored)(event, context);
