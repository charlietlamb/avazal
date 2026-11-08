import type { MailAccountId } from "@avazal/schema/mail/events";
import { Context, Layer, PubSub } from "effect";

export class MailboxReconnects extends Context.Tag(
  "@avazal/mail/MailboxReconnects"
)<MailboxReconnects, PubSub.PubSub<MailAccountId>>() {}

export const MailboxReconnectsLive = Layer.effect(
  MailboxReconnects,
  PubSub.unbounded<MailAccountId>()
);
