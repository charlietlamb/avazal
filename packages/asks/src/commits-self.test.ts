import { describe, expect, test } from "bun:test";
import { commitsSelf } from "./commits-self";

describe("self-promise calibration candidate", () => {
  test.each([
    "I'll fix that.",
    "I’ll send the checklist when the build finishes.",
    "will look tomorrow",
    "I will review the patch.",
    "I promise to write the migration notes.",
    "<@U123>: I'll check the failed job.",
    "Thanks!\nI'll post the results tomorrow.",
    "> Can you run the suite?\nI'll run the unit tests.",
    "```example\n```\nI'll send the report.",
  ])("flags the author's concrete future action: %s", (message) => {
    expect(commitsSelf(message)).toBe(true);
  });

  test.each([
    "",
    "Can you fix that?",
    "We will fix that.",
    "Sam will check the logs.",
    "I'll be online tomorrow.",
    "I already sent it.",
    "I won't send the report.",
    "I will not fix that.",
    "I can review the patch.",
    "I'll try to review the patch.",
    "I'll probably look tomorrow.",
    "I'll look tomorrow if I have time.",
    "Will you look tomorrow?",
    "Will review the patch?",
    "I'll send …",
    "She said: I'll send the report.",
    "“I'll send the report.”",
    "> I'll send the report.",
    ">>> Notes:\nI'll send the report.",
    "&gt;&gt;&gt; Notes:\nI'll send the report.",
    "```\nI'll send the report.\n```",
    "```\nI'll send the report.",
  ])("does not flag a non-commitment: %s", (message) => {
    expect(commitsSelf(message)).toBe(false);
  });
});
