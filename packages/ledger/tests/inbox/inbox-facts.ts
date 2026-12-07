import { Schema } from "effect";
import type { AskFacts, OpenAsk } from "../../src/inbox/facts";
import { AskId, WorkId } from "../../src/schema/ids";
import type { AskChain, AskKind } from "../../src/schema/inbox";
import { LedgerEvent } from "../../src/schema/ledger-event";

const decodeEvent = Schema.decodeUnknownSync(LedgerEvent);

export const at = (minute: number) =>
  `2026-12-06T09:${String(minute).padStart(2, "0")}:00.000Z`;

export const event = (
  seq: number,
  type = "slack.message.posted",
  minute = seq
) =>
  decodeEvent({
    id: `evt_${String(seq).padStart(26, "0")}`,
    seq,
    organizationId: "org_avazal",
    sourceId: "src_slack",
    logicalId: `slack:T1:C1:${seq}`,
    type,
    subject: "slack:T1:C1:1.0",
    title: `Event ${seq}`,
    occurredAt: at(minute),
    receivedAt: at(minute),
    timeSource: "occurred",
    refs: [],
  });

export const askId = (n: number) =>
  AskId.make(`ask_${String(n).padStart(26, "0")}`);

export const ENG_409: AskChain = {
  id: WorkId.make(`wrk_${"9".repeat(26)}`),
  key: "ENG-409",
  title: "Globex export fix",
};

const openAsk = (kind: AskKind = "reply", seq = 10): OpenAsk => ({
  id: askId(1),
  kind,
  reason: kind === "decide" ? "review" : "mention",
  title: "Can you look at the Globex export?",
  asker: { actor: "slack:user:T1:UMAYA" as OpenAsk["asker"]["actor"] },
  addressee: { actor: "slack:user:T1:UCHARLIE" as OpenAsk["asker"]["actor"] },
  event: event(seq),
  place: { source: "slack", name: "#support" },
  openUrl: "https://avazal.slack.com/archives/C1/p1",
});

export const asked = (kind: AskKind = "reply"): AskFacts => ({
  ask: openAsk(kind),
});

export const answered: AskFacts = {
  ask: openAsk(),
  answer: { event: event(20), by: "answered" },
};

export const parked: AskFacts = {
  ...answered,
  request: true,
  chainAtAnswer: ENG_409,
  chainSinceAnswer: ENG_409,
  chain: ENG_409,
};

export const NOW = 1000;

export const finished = (news: "live" | "rollingOut" | "wontShip") => ({
  event: event(30),
  news,
});

export const answer = (
  by: "answered" | "teammate" | "withdrawn",
  seq = 20
) => ({ event: event(seq), by });
