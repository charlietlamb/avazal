import { Context, Layer, PubSub } from "effect";

export class ReminderChanges extends Context.Tag(
  "@avazal/chat/ReminderChanges"
)<ReminderChanges, PubSub.PubSub<void>>() {}

export const ReminderChangesLive = Layer.effect(
  ReminderChanges,
  PubSub.sliding<void>(1)
);
