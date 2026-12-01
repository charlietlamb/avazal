import type { TriggerSensitivity } from "@avazal/schema/ambient/policy";
import {
  PAST_MATCH_DAYS,
  type PastMatchLevels,
} from "@avazal/schema/ambient/triggers/past-match";
import { plural } from "@avazal/ui/lib/text/plural";

export const LEVELS = [
  "strict",
  "standard",
  "relaxed",
] as const satisfies readonly TriggerSensitivity[];

export const LEVEL_LABEL: Readonly<Record<TriggerSensitivity, string>> = {
  strict: "Strict",
  standard: "Standard",
  relaxed: "Relaxed",
};

export const LEVEL_HINT: Readonly<Record<TriggerSensitivity, string>> = {
  strict: "Only runs on unmistakable matches",
  standard: "Runs on clear matches",
  relaxed: "Runs on looser matches and posts them as drafts",
};

export const levelAt = (index: number): TriggerSensitivity =>
  LEVELS[Math.min(LEVELS.length - 1, Math.max(0, Math.round(index)))] ??
  "standard";

export const caughtCount = (
  levels: PastMatchLevels,
  level: TriggerSensitivity
) => plural(levels[level], "message");

export const CAUGHT_SPAN = `in the last ${PAST_MATCH_DAYS} days`;
