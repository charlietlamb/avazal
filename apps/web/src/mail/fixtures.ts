import { Contact, Draft, Thread } from "@avazal/schema/mail";
import { DateTime, Schema } from "effect";
import { charlie } from "@/mail/fixtures/contacts";
import { COMPOSE, ELSEWHERE } from "@/mail/fixtures/elsewhere";
import { NEEDS_REPLY } from "@/mail/fixtures/needs-reply";
import { UPDATES } from "@/mail/fixtures/updates";
import { WAITING } from "@/mail/fixtures/waiting";
import type { MailState } from "@/mail/mail-state";

export const FIXTURE_NOW = DateTime.unsafeMake("2025-10-18T10:00:00Z");

const decodeState = Schema.decodeUnknownSync(
  Schema.Struct({
    self: Contact,
    threads: Schema.Array(Thread),
    compose: Schema.Array(Draft),
  })
);

export const fixtureState = (): MailState =>
  decodeState({
    self: charlie,
    threads: [...NEEDS_REPLY, ...WAITING, ...UPDATES, ...ELSEWHERE],
    compose: COMPOSE,
  });
