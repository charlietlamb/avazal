import { describe, expect, test } from "bun:test";
import { ReactionSignalEvent } from "@avazal/schema/assistant/home";
import {
  DEFAULT_REACTION_SIGNALS,
  DEFAULT_REACTION_TRIGGERS,
  ReactionVerb,
} from "@avazal/schema/assistant/reactions";
import { EmojiName } from "@avazal/schema/slack/ids";
import {
  SIGNAL_ROWS,
  signalEmoji,
  signalsWith,
  triggersWith,
  VERB_ROWS,
  verbEmoji,
} from "@/components/settings/slack/reaction-rows";

describe("reaction rows", () => {
  test("one row per signal event and per verb, in the board's order", () => {
    expect(SIGNAL_ROWS.map(({ key }) => key)).toEqual([
      ...ReactionSignalEvent.literals,
    ]);
    expect(VERB_ROWS.map(({ key }) => key)).toEqual([...ReactionVerb.literals]);
  });

  test("E-18: every signal is off by default", () => {
    expect(
      SIGNAL_ROWS.every(({ key }) => !DEFAULT_REACTION_SIGNALS[key].enabled)
    ).toBe(true);
  });

  test("the default signal and verb emoji never overlap", () => {
    const verbs = verbEmoji(DEFAULT_REACTION_TRIGGERS);
    expect(
      [...signalEmoji(DEFAULT_REACTION_SIGNALS).keys()].filter((name) =>
        verbs.has(name)
      )
    ).toEqual([]);
  });

  test("verb emoji name the verb that owns them", () => {
    expect(verbEmoji(DEFAULT_REACTION_TRIGGERS).get("robot_face")).toBe(
      "Run agent"
    );
  });

  test("a verb may keep its own emoji but not take another verb's", () => {
    const others = verbEmoji(DEFAULT_REACTION_TRIGGERS, "claim");
    expect(others.has("eyes")).toBe(false);
    expect(others.get("bell")).toBe("Watch");
  });

  test("a signal may keep its own emoji but not take another signal's", () => {
    const others = signalEmoji(DEFAULT_REACTION_SIGNALS, "claimed");
    expect(others.has("raised_hand")).toBe(false);
    expect(others.get("rocket")).toBe("Shipped");
  });

  test("signalsWith changes one field of one event", () => {
    const next = signalsWith(DEFAULT_REACTION_SIGNALS, "shipped", {
      enabled: true,
    });
    expect(next.shipped).toEqual({
      ...DEFAULT_REACTION_SIGNALS.shipped,
      enabled: true,
    });
    expect(next.claimed).toBe(DEFAULT_REACTION_SIGNALS.claimed);
  });

  test("triggersWith swaps one verb's emoji", () => {
    const tada = EmojiName.make("tada");
    expect(triggersWith(DEFAULT_REACTION_TRIGGERS, "done", tada)).toEqual({
      ...DEFAULT_REACTION_TRIGGERS,
      done: tada,
    });
  });
});
