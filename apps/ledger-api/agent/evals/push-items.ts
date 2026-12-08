import {
  type AskReason,
  InboxItem,
  type Place,
  type ShownAs,
} from "@avazal/ledger/schema/inbox";
import { Schema } from "effect";
import { gmail, pull, slack } from "./urls";

const MINUTE = 60_000;

const decode = Schema.decodeUnknownSync(InboxItem);

export interface Spec {
  readonly agoMinutes: number;
  readonly id: string;
  readonly place: string;
  readonly reason: AskReason;
  readonly shownAs?: ShownAs;
  readonly source: Place["source"];
  readonly title: string;
  readonly url: string;
  readonly who: string;
}

export const askId = (id: string) => `ask_${id.padStart(26, "0")}`;

export const itemAt = (
  now: number,
  { agoMinutes, id, place, reason, shownAs, source, title, url, who }: Spec
) =>
  decode({
    ask: askId(id),
    kind: shownAs === "decide" ? "decide" : "reply",
    stage: shownAs === undefined ? "done" : "needsYou",
    shownAs,
    title,
    asker: {
      actor: `${source}:user:${who.split(" ")[0]?.toLowerCase()}`,
      name: who,
    },
    lastAskedAt: new Date(now - agoMinutes * MINUTE).toISOString(),
    reason,
    place: { source, name: place },
    openUrl: url,
    unread: true,
  });

export const slackSpec = (
  id: string,
  who: string,
  title: string,
  agoMinutes: number,
  overrides: Partial<Spec> = {}
): Spec => ({
  id,
  who,
  title,
  agoMinutes,
  reason: "thread",
  shownAs: "reply",
  source: "slack",
  place: "#eng",
  url: slack("C0ENG0001", `17651880${id.padStart(2, "0")}.000100`),
  ...overrides,
});

export const emailSpec = (
  id: string,
  who: string,
  title: string,
  agoMinutes: number
): Spec => ({
  id,
  who,
  title,
  agoMinutes,
  reason: "thread",
  shownAs: "reply",
  source: "gmail",
  place: "Inbox",
  url: gmail(`19b3f0c2a${id}`),
});

export const reviewSpec = (
  id: string,
  who: string,
  title: string,
  agoMinutes: number,
  number: number
): Spec => ({
  id,
  who,
  title,
  agoMinutes,
  reason: "review",
  shownAs: "tell",
  source: "github",
  place: "autumn-pricing/autumn",
  url: pull(number),
});
