import {
  type PushMode,
  planPushes,
  pushModeOf,
} from "@avazal/ledger/inbox/push/push-plan";
import {
  DIGEST_LINES,
  digestText,
  realtimeText,
} from "@avazal/ledger/inbox/push/push-text";
import type { InboxItem } from "@avazal/ledger/schema/inbox";
import { countBy, measure } from "./measure";
import type { PushCase } from "./push-cases";
import type { Arm, Score } from "./types";
import { SITE } from "./urls";
import { sumNoise, voiceNoise } from "./voice";

export interface Sent {
  readonly items: readonly InboxItem[];
  readonly kind: PushMode;
  readonly text: string;
}

const needsYou = (items: readonly InboxItem[]) =>
  items.filter(({ stage }) => stage === "needsYou");

const baselineText = ({ asker, ask, place, title }: InboxItem) =>
  `*${asker.name ?? "Someone"}* needs you in ${place.name}\n> ${title}\n<${SITE}/inbox?open=${ask}|Open in Avazal>`;

const before = ({ items, claimed }: PushCase): Sent[] =>
  needsYou(items)
    .filter(({ ask }) => !claimed.has(ask))
    .map((item) => ({
      kind: "realtime",
      text: baselineText(item),
      items: [item],
    }));

const after = ({ items, claimed, muted, state }: PushCase): Sent[] => {
  const plan = planPushes(needsYou(items), { claimed, muted }, state);
  const digest = (plan.digest ?? []).slice(0, DIGEST_LINES);
  return [
    ...(plan.realtime.length > 0
      ? [
          {
            kind: "realtime" as const,
            text: realtimeText(plan.realtime, SITE),
            items: plan.realtime,
          },
        ]
      : []),
    ...(digest.length > 0
      ? [
          {
            kind: "digest" as const,
            text: digestText(plan.digest ?? [], SITE),
            items: digest,
          },
        ]
      : []),
  ];
};

export const runPush = (arm: Arm, pushCase: PushCase) =>
  arm === "before" ? before(pushCase) : after(pushCase);

export const scorePush = (
  { id, muted }: PushCase,
  sent: readonly Sent[]
): Score => {
  const delivered = sent.flatMap(({ items }) => items);
  const realtime = sent.filter(({ kind }) => kind === "realtime");
  return {
    id,
    ...measure(sent.map(({ text }) => text)),
    expected: delivered.length,
    linked: sent.reduce(
      (total, { items, text }) =>
        total +
        countBy(
          items,
          ({ openUrl }) => openUrl !== undefined && text.includes(openUrl)
        ),
      0
    ),
    noise: {
      realtimeForDigestItems: countBy(
        realtime.flatMap(({ items }) => items),
        (item) => pushModeOf(item) === "digest"
      ),
      mutedPushes: countBy(delivered, ({ ask }) => muted.has(ask)),
      ...sumNoise(sent.map(({ text }) => voiceNoise(text))),
    },
  };
};
