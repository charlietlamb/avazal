import type { Fired } from "@avazal/schema/ambient/triggers/fired";
import { Match } from "effect";

export const firedAnnotations = Match.typeTags<Fired>()({
  Matched: ({ conversationId, messageId }) => ({ conversationId, messageId }),
  Due: ({ slot }) => ({ slot: slot.toISOString() }),
  Github: ({ event }) => ({
    deliveryId: event.deliveryId,
    repositoryId: event.repositoryId,
  }),
});
