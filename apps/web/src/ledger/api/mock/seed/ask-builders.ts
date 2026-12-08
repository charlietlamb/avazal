import type { PersonRef } from "@/ledger/api/contract/person";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import { slackMessage } from "@/ledger/api/mock/seed/ask-thread";
import {
  buildEvent,
  type EventSpec,
} from "@/ledger/api/mock/seed/event-builder";
import { wireEvent } from "@/ledger/api/mock/wire-event";

export type AskItem = ServerOutput<"inbox.list">["items"][number];

const SEQ = 9100;
export const SLACK = "https://avazal.slack.com/archives";

export const askId = (slug: string) => `ask_${slug.padEnd(26, "0")}`;

export const actorOf = (person: PersonRef | undefined): AskItem["asker"] =>
  person === undefined
    ? {
        actor: "slack:user:T01:U07INES2KQ",
        name: "Ines Moreau",
        image: "/demo/avatars/ingrid.svg",
      }
    : { actor: `slack:user:T01:${person.id}`, person: person.id };

export const chain = (key: string, title: string) => ({
  id: `wrk_${key.toLowerCase().replace("-", "")}`,
  key,
  title,
});

export const seededEvent = (spec: EventSpec, index: number) =>
  wireEvent(buildEvent(spec, SEQ + index));

export const support = { source: "slack", name: "#support" } as const;
export const eng = { source: "slack", name: "#eng" } as const;

export const reply = (
  slug: string,
  title: string,
  when: string,
  person: PersonRef,
  place: AskItem["place"]
): AskItem => ({
  ask: askId(slug),
  kind: "reply",
  stage: "needsYou",
  shownAs: "reply",
  title,
  asker: actorOf(person),
  lastAskedAt: when,
  reason: "mention",
  cause: {
    _tag: "asked",
    event: seededEvent(slackMessage(slug, when, person, "support", title), 0),
  },
  place,
  exit: "reply",
  openUrl: `${SLACK}/C01SUPPORT/p1733222880`,
  unread: true,
});

export const waiting = (
  slug: string,
  title: string,
  when: string,
  person: PersonRef | undefined,
  place: AskItem["place"],
  waitsOn: ReturnType<typeof chain>
): AskItem => ({
  ask: askId(slug),
  kind: "reply",
  stage: "waiting",
  title,
  asker: actorOf(person),
  lastAskedAt: when,
  reason: "mention",
  place,
  chain: waitsOn,
  exit: "comesBack",
  openUrl: `${SLACK}/C02ENG/p1733158680`,
  unread: false,
});
