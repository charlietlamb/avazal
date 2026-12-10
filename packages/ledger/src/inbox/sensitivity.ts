import { Schema } from "effect";

export const Sensitivity = Schema.Literal("quiet", "balanced", "all");
export type Sensitivity = typeof Sensitivity.Type;

export const NoteKind = Schema.Literal(
  "slack",
  "email",
  "github",
  "linear",
  "code"
);
export type NoteKind = typeof NoteKind.Type;

export const NotePicks = Schema.partial(
  Schema.Record({ key: NoteKind, value: Schema.Literal("skip", "flag") })
);
export type NotePicks = typeof NotePicks.Type;

export const NOTE_KINDS: Readonly<Record<NoteKind, string>> = {
  slack: "Slack messages",
  email: "emails",
  github: "GitHub notifications",
  linear: "Linear notifications",
  code: "anything about code, such as pull requests, reviews, CI, builds, deploys and bugs",
};

const IMPORTANT_BAR: Readonly<Record<Sensitivity, number>> = {
  quiet: 0.6,
  balanced: 0.1,
  all: 0,
};

export const NOW_BAR = IMPORTANT_BAR.quiet;

const LOUDER: Readonly<Record<Sensitivity, Sensitivity>> = {
  quiet: "balanced",
  balanced: "balanced",
  all: "all",
};

const SOURCES: Readonly<Record<string, NoteKind>> = {
  slack: "slack",
  gmail: "email",
  github: "github",
  linear: "linear",
};

export interface Rating {
  readonly aboutCode?: number | undefined;
  readonly blocking?: number | undefined;
  readonly important?: number | undefined;
}

export interface InboxTuning {
  readonly picks: NotePicks;
  readonly sensitivity: Sensitivity;
}

export const DEFAULT_TUNING: InboxTuning = { sensitivity: "quiet", picks: {} };

const kindsOf = (type: string, rating: Rating): NoteKind[] => {
  const source = SOURCES[type.split(".")[0] ?? ""];
  const code = source === "github" || (rating.aboutCode ?? 0) >= 0.5;
  return [...(source ? [source] : []), ...(code ? ["code" as const] : [])];
};

export const shows = (
  { picks, sensitivity }: InboxTuning,
  type: string,
  rating: Rating
) => {
  const chosen = kindsOf(type, rating).map((kind) => picks[kind]);
  if (chosen.includes("skip")) {
    return false;
  }
  const stop = chosen.includes("flag") ? LOUDER[sensitivity] : sensitivity;
  return (rating.important ?? 1) >= IMPORTANT_BAR[stop];
};
