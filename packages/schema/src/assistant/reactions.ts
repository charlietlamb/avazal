import { Schema } from "effect";
import { EmojiName } from "../slack/ids";
import { type ReactionSignals, ReactionSignals as Signals } from "./home";

export const ReactionVerb = Schema.Literal("claim", "run", "watch", "done");
export type ReactionVerb = typeof ReactionVerb.Type;

export const ReactionTriggers = Schema.Record({
  key: ReactionVerb,
  value: EmojiName,
});
export type ReactionTriggers = typeof ReactionTriggers.Type;

export const DEFAULT_REACTION_TRIGGERS: ReactionTriggers = Schema.decodeSync(
  ReactionTriggers
)({
  claim: "eyes",
  run: "robot_face",
  watch: "bell",
  done: "white_check_mark",
});

const signal = (emoji: string, as: "user" | "bot") => ({
  enabled: false,
  emoji,
  as,
  sharedChannels: false,
});

export const DEFAULT_REACTION_SIGNALS: ReactionSignals = Schema.decodeSync(
  Signals
)({
  claimed: signal("raised_hand", "user"),
  working: signal("hammer_and_wrench", "bot"),
  shipped: signal("rocket", "bot"),
  failed: signal("warning", "bot"),
  watching: signal("mag", "user"),
});

export const verbsDistinct = (triggers: ReactionTriggers) =>
  new Set(Object.values(triggers)).size === Object.keys(triggers).length;

export const reactionsDisjoint = (
  signals: ReactionSignals,
  triggers: ReactionTriggers
) => {
  const verbs = new Set<string>(Object.values(triggers));
  return Object.values(signals).every(({ emoji }) => !verbs.has(emoji));
};
