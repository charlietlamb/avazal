import type { LinkEvent } from "../extract/link-event";
import { millisOf, textAt } from "../extract/link-event";

export type DocKind = "thread" | "pull request" | "ticket" | "issue";

export interface WorkDoc {
  readonly first: number;
  readonly firstEvent: string;
  readonly kind: DocKind;
  readonly last: number;
  readonly lines: readonly string[];
  readonly people: ReadonlySet<string>;
  readonly state?: string;
  readonly subject: string;
  readonly title: string;
}

export type NameOf = (actor: string | undefined) => string | undefined;
export type PersonOf = (actor: string) => string;

const PULL = /^github:[^/]+\/[^/]+\/pull\/\d+$/;
const ISSUE = /^github:[^/]+\/[^/]+\/issues\/\d+$/;

export const kindOf = (subject: string): DocKind | undefined => {
  if (subject.startsWith("slack:")) {
    return "thread";
  }
  if (subject.startsWith("linear:")) {
    return "ticket";
  }
  if (PULL.test(subject)) {
    return "pull request";
  }
  return ISSUE.test(subject) ? "issue" : undefined;
};

const MAX_LINES = 40;

const lineOf = (event: LinkEvent, nameOf: NameOf) => {
  const who = nameOf(event.actor) ?? "someone";
  const what = event.text?.trim() || event.title;
  return `${who}: ${what}`;
};

const stateOf = (events: readonly LinkEvent[]) =>
  events
    .map(
      (event) =>
        textAt(event, "data.state") ??
        (event.type.endsWith(".merged") ? "merged" : undefined)
    )
    .filter((state) => state !== undefined)
    .at(-1);

const headlineOf = (kind: DocKind, events: readonly LinkEvent[]) => {
  const [first] = events;
  if (kind === "thread") {
    return first?.text?.trim().split("\n")[0]?.slice(0, 160) ?? "";
  }
  return textAt(first as LinkEvent, "data.title") ?? first?.title ?? "";
};

export const docOf = (
  subject: string,
  events: readonly LinkEvent[],
  nameOf: NameOf,
  personOf: PersonOf
): WorkDoc | undefined => {
  const kind = kindOf(subject);
  const sorted = [...events].sort((a, b) => millisOf(a) - millisOf(b));
  const [first] = sorted;
  if (kind === undefined || first === undefined) {
    return;
  }
  const state = stateOf(sorted);
  return {
    subject,
    kind,
    firstEvent: first.id,
    title: headlineOf(kind, sorted),
    lines: sorted.slice(0, MAX_LINES).map((event) => lineOf(event, nameOf)),
    people: new Set(
      sorted.flatMap((event) => (event.actor ? [personOf(event.actor)] : []))
    ),
    first: millisOf(first),
    last: millisOf(sorted.at(-1) as LinkEvent),
    ...(state ? { state } : {}),
  };
};
