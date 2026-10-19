import { Context, Layer, PubSub } from "effect";
import type { MailAccountId } from "../domain/account";

export class MailboxReconnects extends Context.Tag(
  "@avazal/mail/MailboxReconnects"
)<MailboxReconnects, PubSub.PubSub<MailAccountId>>() {}

export const MailboxReconnectsLive = Layer.effect(
  MailboxReconnects,
  PubSub.unbounded<MailAccountId>()
);
