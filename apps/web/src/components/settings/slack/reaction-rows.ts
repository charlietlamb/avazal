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
  readonly description: string;
  readonly key: Key;
  readonly label: string;
}

export const SIGNAL_ROWS: readonly ReactionRow<ReactionSignalEvent>[] = [
  {
    key: "claimed",
    label: "Claimed",
    description: "You or your agent took the ask",
  },
  {
    key: "working",
    label: "Working",
    description: "An agent is running on it",
  },
  {
    key: "shipped",
    label: "Shipped",
    description: "The PR merged or the issue closed",
  },
  {
    key: "failed",
    label: "Failed",
    description: "The agent run didn’t finish",
  },
  {
    key: "watching",
    label: "Watching",
    description: "You follow it without owning it",
  },
];

export const VERB_ROWS: readonly ReactionRow<ReactionVerb>[] = [
  { key: "claim", label: "Claim", description: "Make the ask yours" },
  {
    key: "run",
    label: "Run agent",
    description: "Hand it to your default agent",
  },
  {
    key: "watch",
    label: "Watch",
    description: "Follow it without claiming it",
  },
  { key: "done", label: "Done", description: "Clear it from Owed" },
];

export type EmojiOwners = ReadonlyMap<string, string>;

export const verbEmoji = (triggers: ReactionTriggers): EmojiOwners =>
  new Map(VERB_ROWS.map(({ key, label }) => [triggers[key], label]));

export const signalEmoji = (signals: ReactionSignals): EmojiOwners =>
  new Map(SIGNAL_ROWS.map(({ key, label }) => [signals[key].emoji, label]));

export const verbEmojiExcept = (
  triggers: ReactionTriggers,
  verb: ReactionVerb
): EmojiOwners =>
  new Map(
    VERB_ROWS.filter(({ key }) => key !== verb).map(({ key, label }) => [
      triggers[key],
      label,
    ])
  );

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
