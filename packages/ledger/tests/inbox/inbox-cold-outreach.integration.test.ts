import { expect } from "bun:test";
import { asksAction } from "@avazal/asks/ask-questions";
import { it } from "@avazal/testing/effect-test";
import { Clock, Effect, Layer } from "effect";
import { InboxStoreLive } from "../../src/inbox/store/inbox-store-live";
import { post } from "../asks/ask-support";
import {
  answerBy,
  judgeAll,
  judgeStores,
  labelsOf,
} from "../asks/judge-support";
import { tailAfter, withStore } from "../support/test-store";
import { CHARLIE, group, join, personOf } from "./inbox-support";

const RECIPIENT = "email:user:owner@example.test";
const SENDER = "email:user:sender@example.test";
const PITCH = "My agency can handle your payroll. Could we book a demo?";
const SPECULATIVE =
  "Do you have any software roles coming up? I attached a résumé and can share a portfolio.";
const CASES = [
  ["speculative", SPECULATIVE],
  ["cold-pitch", PITCH],
  ["cold-follow-up", PITCH, "gmail:unanswered"],
  [
    "customer",
    "I'm new to your product. Can you help me recover a failed export?",
  ],
  [
    "posted-role",
    "I saw your advertised Platform Engineer opening. Could we arrange an interview?",
  ],
  [
    "active-search",
    "I heard your team is actively recruiting a database engineer. Could we discuss that role?",
  ],
  [
    "invited",
    "You asked me to send a résumé even if there’s no opening yet. Can we talk on Friday?",
  ],
  ["hiring-thread", SPECULATIVE, "gmail:hiring-invitation"],
  ["vendor-thread", PITCH, "gmail:vendor-root"],
] as const;

const layer = withStore(Layer.mergeAll(judgeStores, InboxStoreLive));

it.live(layer)("Inbox cold outreach", (test) => {
  test.effect(
    "keeps cold asks in Log only and preserves genuine requests",
    () =>
      Effect.gen(function* () {
        const org = "org_inbox_cold_outreach";
        const now = yield* Clock.currentTimeMillis;
        const at = (offset: number) => new Date(now + offset).toISOString();
        const sent = (
          id: string,
          replyTo?: string,
          offset = -1000,
          actor = RECIPIENT
        ) =>
          post(org, {
            actor,
            at: at(offset),
            subject: `gmail:${id}`,
            text: "Please follow up with more details.",
            type: "gmail.message.sent",
            ...(replyTo === undefined ? {} : { replyTo }),
          });
        answerBy(({ questions, state }) => {
          const mailPolicy =
            JSON.stringify(questions.asksAction) !==
            JSON.stringify(asksAction.wire);
          const input = JSON.stringify(state);
          const cold =
            !input.includes('"recipientEngaged":true') &&
            (input.includes(SPECULATIVE) || input.includes(PITCH));
          return { asksAction: mailPolicy && cold ? 0.05 : 0.93 };
        });
        yield* join(org, RECIPIENT, personOf(CHARLIE));
        yield* sent("hiring-invitation");
        yield* sent(
          "vendor-reply",
          "gmail:vendor-root",
          -1000,
          "email:user:alias@example.test"
        );
        yield* sent("later-reply", "gmail:unanswered", 1000);
        for (const [index, [id, text, replyTo]] of CASES.entries()) {
          yield* post(org, {
            actor: SENDER,
            at: at(index),
            data: { addressee: RECIPIENT },
            subject: `gmail:${id}`,
            text,
            type: "gmail.message.received",
            ...(replyTo === undefined ? {} : { replyTo }),
          });
        }
        yield* judgeAll(org);
        const inbox = yield* group(org, CHARLIE, "needsYou");
        expect(inbox.map(({ title }) => title).sort()).toEqual([
          "gmail:active-search",
          "gmail:customer",
          "gmail:hiring-thread",
          "gmail:invited",
          "gmail:posted-role",
          "gmail:vendor-thread",
        ]);
        const labels = yield* labelsOf(org);
        expect(
          labels
            .filter(({ question }) => question === "asksAction")
            .map(({ policy_version }) => policy_version)
        ).toEqual(Array.from(CASES, () => "inbox-gmail-asks-2"));
        const log = yield* tailAfter(org, { afterSeq: 0, limit: 25 });
        const subjects = log.items.map(({ subject }) => subject);
        for (const [id] of CASES) {
          expect(subjects.some((subject) => subject === `gmail:${id}`)).toBe(
            true
          );
        }
      })
  );
});
