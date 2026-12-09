import {
  type Link,
  turnMessage,
  turnText,
} from "@avazal/ledger/agent/agent-message";
import { pushMessage } from "@avazal/ledger/inbox/push/push-message";
import {
  type PushMode,
  planPushes,
  pushModeOf,
} from "@avazal/ledger/inbox/push/push-plan";
import type { InboxItem } from "@avazal/ledger/schema/inbox";
import {
  parseSlackLink,
  slackConversationUrl,
} from "@avazal/search/text/slack";
import { Option } from "effect";
import { countBy, measure } from "./measure";
import type { PushCase } from "./push-cases";
import type { Arm, Score } from "./types";
import { SITE } from "./urls";
import { sumNoise, voiceNoise } from "./voice";

export interface Planned {
  readonly items: readonly InboxItem[];
  readonly kind: PushMode;
  readonly message: ReturnType<typeof pushMessage>;
}

export interface Sent {
  readonly items: readonly InboxItem[];
  readonly kind: PushMode;
  readonly links: readonly Link[];
  readonly text: string;
}

export type Write = (id: string, turn: string) => Promise<string>;

const needsYou = (items: readonly InboxItem[]) =>
  items.filter(({ stage }) => stage === "needsYou");

export const permalinkOf = (openUrl: string) => {
  const link = parseSlackLink(openUrl);
  return slackConversationUrl(
    "autumn",
    link?.channel ?? "",
    link?.message ?? null
  );
};

const permalinks = (items: readonly InboxItem[]) =>
  new Map(
    items.flatMap(({ ask, openUrl, place }) =>
      place.source === "slack" && openUrl !== undefined
        ? [[ask, permalinkOf(openUrl)] as const]
        : []
    )
  );

const baselineText = ({ asker, ask, place, title }: InboxItem) =>
  `*${asker.name ?? "Someone"}* needs you in ${place.name}\n> ${title}\n<${SITE}/inbox?open=${ask}|Open in Avazal>`;

const before = ({ items, claimed }: PushCase): Sent[] =>
  needsYou(items)
    .filter(({ ask }) => !claimed.has(ask))
    .map((item) => ({
      kind: "realtime",
      text: baselineText(item),
      items: [item],
      links: [],
    }));

export const planned = ({
  items,
  claimed,
  muted,
  state,
}: PushCase): Planned[] => {
  const plan = planPushes(
    needsYou(items),
    { claimed, muted, settling: new Set() },
    state
  );
  return [
    { kind: "realtime" as const, items: plan.realtime },
    { kind: "digest" as const, items: plan.digest ?? [] },
  ]
    .filter(({ items: due }) => due.length > 0)
    .map(({ kind, items: due }) => ({
      kind,
      items: due,
      message: pushMessage(kind, due, permalinks(due), SITE),
    }));
};

const after = async (pushCase: PushCase, write: Write): Promise<Sent[]> =>
  Promise.all(
    planned(pushCase).map(async ({ kind, items, message }) => {
      const reply = await write(
        `${pushCase.id}:${kind}`,
        turnMessage(message.instruction, message.event)
      );
      return {
        kind,
        items,
        links: message.links,
        text: Option.getOrElse(
          turnText(reply, message.links, message.lines),
          () => ""
        ),
      };
    })
  );

export const runPush = (arm: Arm, pushCase: PushCase, write: Write) =>
  arm === "before" ? Promise.resolve(before(pushCase)) : after(pushCase, write);

export const scorePush = (
  { id, muted }: PushCase,
  sent: readonly Sent[]
): Score => {
  const delivered = sent.flatMap(({ items }) => items);
  const realtime = sent.filter(({ kind }) => kind === "realtime");
  return {
    id,
    ...measure(sent.map(({ text }) => text)),
    expected: sent.reduce((total, { links }) => total + links.length, 0),
    linked: sent.reduce(
      (total, { links, text }) =>
        total + countBy(links, ({ url }) => text.includes(url)),
      0
    ),
    noise: {
      realtimeForDigestItems: countBy(
        realtime.flatMap(({ items }) => items),
        (item) => pushModeOf(item) === "digest"
      ),
      mutedPushes: countBy(delivered, ({ ask }) => muted.has(ask)),
      unwritten: countBy(sent, ({ text }) => text === ""),
      ...sumNoise(sent.map(({ text }) => voiceNoise(text))),
    },
    text: sent.map(({ text }) => text).join("\n\n"),
  };
};
