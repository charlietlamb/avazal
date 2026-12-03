import type {
  ReactionSignal,
  ReactionSignalEvent,
  ReactionSignals,
} from "@avazal/schema/assistant/home";
import type {
  ReactionTriggers,
  ReactionVerb,
} from "@avazal/schema/assistant/reactions";
import type { EmojiName } from "@avazal/schema/slack/ids";

interface ReactionRow<Key> {
  readonly key: Key;
  readonly label: string;
}

export const SIGNAL_ROWS: readonly ReactionRow<ReactionSignalEvent>[] = [
  {
    key: "claimed",
    label: "Claimed",
  },
  {
    key: "working",
    label: "Working",
  },
  {
    key: "shipped",
    label: "Shipped",
  },
  {
    key: "failed",
    label: "Failed",
  },
  {
    key: "watching",
    label: "Watching",
  },
];

export const VERB_ROWS: readonly ReactionRow<ReactionVerb>[] = [
  { key: "claim", label: "Claim" },
  {
    key: "run",
    label: "Run agent",
  },
  {
    key: "watch",
    label: "Watch",
  },
  { key: "done", label: "Done" },
];

export type EmojiOwners = ReadonlyMap<string, string>;

const ownersOf = <Key extends string>(
  rows: readonly ReactionRow<Key>[],
  emojiOf: (key: Key) => string,
  except?: Key
): EmojiOwners =>
  new Map(
    rows
      .filter(({ key }) => key !== except)
      .map(({ key, label }) => [emojiOf(key), label])
  );

export const verbEmoji = (
  triggers: ReactionTriggers,
  except?: ReactionVerb
): EmojiOwners => ownersOf(VERB_ROWS, (verb) => triggers[verb], except);

export const signalEmoji = (
  signals: ReactionSignals,
  except?: ReactionSignalEvent
): EmojiOwners =>
  ownersOf(SIGNAL_ROWS, (event) => signals[event].emoji, except);

export const signalsWith = (
  signals: ReactionSignals,
  event: ReactionSignalEvent,
  patch: Partial<ReactionSignal>
): ReactionSignals => ({
  ...signals,
  [event]: { ...signals[event], ...patch },
});

export const triggersWith = (
  triggers: ReactionTriggers,
  verb: ReactionVerb,
  emoji: EmojiName
): ReactionTriggers => ({ ...triggers, [verb]: emoji });
