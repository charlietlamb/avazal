import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer } from "effect";
import { EventStoreLive } from "../../src/store/event-store-live";
import { live, minutesAgo, note } from "../support/notes";
import { scriptedJudge } from "../support/test-judge";
import { linkerWith, linkUp } from "../support/test-linker";
import { append, seedSource, withStore } from "../support/test-store";

const SOURCE = "src_history";
const CHANNEL = "slack:C0AM2CY6BB8";
const ISSUE = "linear:AUT-38";
const ISSUE_TITLE = "Collect signed processor agreements from subprocessors";
const CHARLIE = "slack:user:UCHARLIE";
const AYUSH = "slack:user:UAYUSH";
const OTHER = "github:user:mia";
const DAY = 24 * 60;

const VENDORS = [
  "Trigger.dev background job execution",
  "Tinybird usage analytics",
  "Sentry error monitoring",
  "Confluent event streaming",
  "Neon database",
  "Svix webhook delivery",
  "Trust Center page",
];

interface Card {
  readonly conversation?: string;
  readonly title: string;
}

const shortlisted: string[][] = [];

const judge = scriptedJudge((state) => {
  const { source, candidates } = state as {
    source: Card;
    candidates: Record<string, Card>;
  };
  const dpa = source.conversation?.includes("DPA") === true;
  if (dpa) {
    shortlisted.push(Object.values(candidates).map(({ title }) => title));
  }
  return Object.fromEntries(
    Object.entries(candidates).map(([name, card]) => [
      name,
      !dpa && card.title === ISSUE_TITLE ? 0.6 : 0.05,
    ])
  );
});

const layer = withStore(Layer.merge(EventStoreLive, linkerWith(judge)));

const post = (
  org: string,
  subject: string,
  minutes: number,
  fields: { actor: string; replyTo?: string; text: string; title?: string }
) =>
  append(
    org,
    live(SOURCE, [
      note(subject, {
        subject,
        title: fields.title ?? "Message in #team",
        text: fields.text,
        actor: fields.actor,
        occurredAt: minutesAgo(minutes),
        refs: fields.replyTo ? [{ to: fields.replyTo, rel: "replies_to" }] : [],
      }),
    ])
  );

it.live(layer)("judge history signal", (test) => {
  test.effect(
    "work a channel's people discussed before is shortlisted without sharing a word",
    () =>
      Effect.gen(function* () {
        const org = "org_history_dpa";
        yield* seedSource(org, SOURCE);
        yield* post(org, ISSUE, 10 * DAY, {
          actor: CHARLIE,
          title: ISSUE_TITLE,
          text: "gather countersigned paperwork from every subprocessor",
        });
        yield* post(org, `${CHANNEL}:100.000`, 5 * DAY, {
          actor: CHARLIE,
          text: "who is collecting the signed processor agreements",
        });
        yield* post(org, `${CHANNEL}:101.000`, 5 * DAY - 5, {
          actor: AYUSH,
          text: "I will chase the subprocessors for their signed agreements",
          replyTo: `${CHANNEL}:100.000`,
        });
        yield* linkUp(org);
        for (const [index, vendor] of VENDORS.slice(0, 5).entries()) {
          yield* post(
            org,
            `github:useautumn/autumn/pull/${6850 + index}`,
            DAY,
            {
              actor: OTHER,
              title: `Add ${vendor} to the team draft`,
              text: `add ${vendor}, we also need email delivery`,
            }
          );
        }
        for (let index = 0; index < 30; index++) {
          yield* post(
            org,
            `github:useautumn/autumn/pull/${6800 + index}`,
            4 * DAY,
            {
              actor: OTHER,
              title: `Refactor billing module part ${index}`,
              text: "moves invoice proration into its own file",
            }
          );
        }
        yield* post(org, `${CHANNEL}:200.000`, 2, {
          actor: CHARLIE,
          text: "@Ayush to add to the DPA Trigger.dev — Background job execution Tinybird — Usage analytics Sentry — Error monitoring Confluent — Event streaming Neon",
        });
        yield* post(org, `${CHANNEL}:201.000`, 1, {
          actor: AYUSH,
          text: "> Svix — Webhook delivery; add to the Trust Center too we also need motherduck but they dont have public DPAs - can you maybe draft an email to those team",
          replyTo: `${CHANNEL}:200.000`,
        });
        shortlisted.length = 0;
        yield* Effect.repeatN(linkUp(org), 3);
        expect(shortlisted.length).toBeGreaterThan(0);
        expect(shortlisted.at(-1)).toContain(ISSUE_TITLE);
      })
  );
});
