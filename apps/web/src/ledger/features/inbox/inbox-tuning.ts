import type { InboxSettings } from "@/ledger/queries/inbox-queries";

type Sensitivity = InboxSettings["sensitivity"];
type Picks = InboxSettings["picks"];
type Kind = keyof Picks;

export const STOP_LABEL: Readonly<Record<Sensitivity, string>> = {
  quiet: "Quiet",
  balanced: "Balanced",
  all: "Everything",
};

const STOP_HINT: Readonly<Record<Sensitivity, string>> = {
  quiet: "Only what clearly needs you",
  balanced: "Adds routine asks",
  all: "Every ask",
};

export const STOP_OPTIONS = (["quiet", "balanced", "all"] as const).map(
  (value) => ({ value, label: STOP_LABEL[value], hint: STOP_HINT[value] })
);

const KIND_LABEL: Readonly<Record<Kind, string>> = {
  slack: "Slack",
  email: "email",
  github: "GitHub",
  linear: "Linear",
  code: "code",
};

const listOf = (kinds: readonly Kind[]) => {
  const names = kinds.map((kind) => KIND_LABEL[kind]);
  const last = names.pop();
  return names.length === 0 ? last : `${names.join(", ")} and ${last}`;
};

const kindsPicked = (picks: Picks, pick: "skip" | "flag") =>
  (Object.keys(picks) as Kind[]).filter((kind) => picks[kind] === pick);

export const noteReading = ({ note, picks }: InboxSettings) => {
  if (note === "") {
    return null;
  }
  const skipped = kindsPicked(picks, "skip");
  const flagged = kindsPicked(picks, "flag");
  const parts = [
    skipped.length > 0 ? `Leaving out ${listOf(skipped)}` : null,
    flagged.length > 0 ? `Flagging ${listOf(flagged)}` : null,
  ].filter((part) => part !== null);
  return parts.length === 0 ? "Names no app or code" : parts.join(" · ");
};
