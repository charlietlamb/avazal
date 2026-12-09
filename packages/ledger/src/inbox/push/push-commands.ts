import { Option } from "effect";

export type PushCommand =
  | { readonly _tag: "mute" }
  | { readonly _tag: "unmute" }
  | { readonly _tag: "resume" }
  | { readonly _tag: "quiet"; readonly hours: number };

export const QUIET_HOURS = 4;
const MAX_QUIET_HOURS = 72;

const WORDS: Readonly<Record<string, PushCommand>> = {
  mute: { _tag: "mute" },
  "mute this": { _tag: "mute" },
  "mute thread": { _tag: "mute" },
  "mute this thread": { _tag: "mute" },
  unmute: { _tag: "unmute" },
  "unmute this": { _tag: "unmute" },
  "unmute thread": { _tag: "unmute" },
  "unmute this thread": { _tag: "unmute" },
  resume: { _tag: "resume" },
  unquiet: { _tag: "resume" },
};

const QUIET = /^(?:be )?quiet(?: for (\d{1,2}) ?h(?:ours?)?)?$/;
const TRAILING_PUNCTUATION = /[.!]+$/;
const WHITESPACE = /\s+/g;

export const pushCommandOf = (text: string): Option.Option<PushCommand> => {
  const said = text
    .trim()
    .toLowerCase()
    .replace(TRAILING_PUNCTUATION, "")
    .replace(WHITESPACE, " ");
  const word = WORDS[said];
  if (word !== undefined) {
    return Option.some(word);
  }
  const quiet = QUIET.exec(said);
  return quiet === null
    ? Option.none()
    : Option.some({
        _tag: "quiet",
        hours: Math.min(
          Number(quiet[1] ?? QUIET_HOURS) || QUIET_HOURS,
          MAX_QUIET_HOURS
        ),
      });
};

export const commandReply = (command: PushCommand, found: boolean) => {
  switch (command._tag) {
    case "mute":
      return found
        ? "muted, you won't hear about this thread again. `unmute` brings it back."
        : "reply `mute` under one of my pushes to mute that thread.";
    case "unmute":
      return found
        ? "unmuted, you're back on this thread."
        : "reply `unmute` under the push you muted.";
    case "quiet":
      return `going quiet for ${command.hours}h. anything new waits for your morning digest. \`resume\` to undo.`;
    default:
      return "back on, pushes are flowing again.";
  }
};
