import { Schema } from "effect";

export const TRIGGER_NAME_MAX = 60;

export const TRIGGER_PROMPT_MAX = 2000;

export const TriggerName = Schema.Trim.pipe(
  Schema.minLength(1),
  Schema.maxLength(TRIGGER_NAME_MAX)
);

export const TriggerPrompt = Schema.Trim.pipe(
  Schema.minLength(1),
  Schema.maxLength(TRIGGER_PROMPT_MAX)
);

export const nameFrom = (text: string) => {
  const line = text.trim().replace(/\s+/g, " ");
  return line.length > TRIGGER_NAME_MAX
    ? `${line.slice(0, TRIGGER_NAME_MAX - 1).trimEnd()}…`
    : line;
};
