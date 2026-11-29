import type { ChatChange } from "@avazal/chat/domain/changes";
import type { ChatFollowUp } from "@avazal/chat/ports/chat-provider-types";
import { Option, Schema } from "effect";
import type { EventContext, MappedEvent } from "./to-changes";

export type EventHandler = (raw: unknown, context: EventContext) => MappedEvent;

const NOTHING: MappedEvent = { changes: [], followUps: [] };
export const UNDECODABLE: MappedEvent = { ...NOTHING, undecodable: true };

export const changesOnly = (changes: readonly ChatChange[]): MappedEvent => ({
  changes,
  followUps: [],
});

export const followUpsOnly = (
  followUps: readonly ChatFollowUp[]
): MappedEvent => ({ changes: [], followUps });

export const ignored: EventHandler = () => NOTHING;

export const decoded =
  <A, I>(
    schema: Schema.Schema<A, I>,
    map: (event: A, context: EventContext) => MappedEvent
  ): EventHandler =>
  (raw, context) =>
    Schema.decodeUnknownOption(schema)(raw).pipe(
      Option.match({
        onNone: () => UNDECODABLE,
        onSome: (event) => map(event, context),
      })
    );
