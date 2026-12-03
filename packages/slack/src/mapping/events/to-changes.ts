import { ChatChange } from "@avazal/chat/domain/changes";
import type { ChatFollowUp } from "@avazal/chat/ports/chat-provider-types";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";
import type { EventCallback } from "../../schemas/events/events";
import { CONVERSATION_EVENTS } from "./conversation-events";
import { type EventHandler, ignored, UNDECODABLE } from "./event-handler";
import { messageEvent } from "./message-events";
import { PIN_EVENTS } from "./pin-events";
import { REACTION_EVENTS } from "./reaction-events";
import { WORKSPACE_EVENTS } from "./workspace-events";

export interface EventContext {
  readonly authorizedMemberIds: readonly ExternalId[];
  readonly eventTime?: number | undefined;
  readonly teamId: ExternalId;
}

export interface MappedEvent {
  readonly changes: readonly ChatChange[];
  readonly followUps: readonly ChatFollowUp[];
  readonly undecodable?: boolean;
}

const HANDLERS: ReadonlyMap<string, EventHandler> = new Map(
  Object.entries({
    message: messageEvent,
    app_mention: messageEvent,
    ...REACTION_EVENTS,
    ...PIN_EVENTS,
    ...CONVERSATION_EVENTS,
    ...WORKSPACE_EVENTS,
  })
);

const validChanges = Schema.is(Schema.Array(ChatChange));

export const eventChanges = (
  event: EventCallback["event"],
  context: EventContext
): MappedEvent => {
  const mapped = (HANDLERS.get(event.type) ?? ignored)(event, context);
  return validChanges(mapped.changes) ? mapped : UNDECODABLE;
};
