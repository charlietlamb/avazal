import { plainText } from "../../sources/slack/mapping/text-signals";
import type { LinkEvent } from "../extract/link-event";
import { currentVersions, millisOf, textAt } from "../extract/link-event";

export type DocKind = "thread" | "pull request" | "ticket" | "issue";

export interface WorkDoc {
  readonly branch?: string;
  readonly channel?: string;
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
type PeopleOf = (actor: string) => readonly string[];

export interface ActorNames {
  readonly nameOf: NameOf;
  readonly peopleOf: PeopleOf;
}

export const CONVERSATION = /^(?:slack|gmail):/;
const PULL = /^github:[^/]+\/[^/]+\/pull\/\d+$/;
const ISSUE = /^github:[^/]+\/[^/]+\/issues\/\d+$/;

const kindOf = (subject: string): DocKind | undefined => {
  if (CONVERSATION.test(subject)) {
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

export const isJudged = (subject: string) => kindOf(subject) !== undefined;

const MAX_LINES = 40;

const textOf = (event: LinkEvent, { nameOf }: ActorNames) => {
  const text = event.text?.trim();
  if (!text || event.producer !== "slack") {
    return text || undefined;
  }
  const team = textAt(event, "data.teamId");
  return plainText(text, (user) => nameOf(`slack:user:${team}:${user}`), {
    urls: true,
  });
};

const actionOf = (event: LinkEvent) => {
  const verb = event.type.slice(event.type.lastIndexOf(".") + 1);
  const state = textAt(event, "data.state");
  return state === undefined || state === verb
    ? verb.replaceAll("_", " ")
    : `${verb.replaceAll("_", " ")}: ${state}`;
};

const linesOf = (events: readonly LinkEvent[], names: ActorNames) => {
  const shown = new Set<string>();
  return events.slice(0, MAX_LINES).map((event) => {
    const text = textOf(event, names);
    const fresh = text !== undefined && !shown.has(text);
    if (fresh) {
      shown.add(text);
    }
    return `${names.nameOf(event.actor) ?? "someone"}: ${fresh ? text : actionOf(event)}`;
  });
};

const latestAt = (events: readonly LinkEvent[], path: string) =>
  events
    .map((event) => textAt(event, path))
    .filter((value) => value !== undefined)
    .at(-1);

const startOf = (events: readonly LinkEvent[], first: LinkEvent) =>
  Math.min(
    millisOf(first),
    ...events.flatMap((event) => {
      const created = Date.parse(textAt(event, "data.createdAt") ?? "");
      return Number.isNaN(created) ? [] : [created];
    })
  );

const stateOf = (events: readonly LinkEvent[]) =>
  events
    .map(
      (event) =>
        textAt(event, "data.state") ??
        (event.type.endsWith(".merged") ? "merged" : undefined)
    )
    .filter((state) => state !== undefined)
    .at(-1);

const headlineOf = (
  kind: DocKind,
  first: LinkEvent,
  lines: readonly string[]
) =>
  kind === "thread" && first.producer !== "gmail"
    ? (lines[0]?.slice(lines[0].indexOf(": ") + 2).slice(0, 160) ?? "")
    : first.title;

export const docOf = (
  subject: string,
  events: readonly LinkEvent[],
  names: ActorNames
): WorkDoc | undefined => {
  const kind = kindOf(subject);
  const sorted = [...events].sort((a, b) => millisOf(a) - millisOf(b));
  const current = currentVersions(sorted);
  const [first] = sorted;
  const [opening] = current;
  if (kind === undefined || first === undefined || opening === undefined) {
    return;
  }
  const lines = linesOf(current, names);
  const state = stateOf(current);
  const branch = latestAt(current, "data.headRef");
  const channel = latestAt(current, "data.channelName");
  return {
    subject,
    kind,
    firstEvent: first.id,
    title: headlineOf(kind, opening, lines),
    lines,
    people: new Set(
      current.flatMap((event) =>
        event.actor ? names.peopleOf(event.actor) : []
      )
    ),
    first: startOf(current, first),
    last: millisOf(current.at(-1) as LinkEvent),
    ...(state ? { state } : {}),
    ...(branch ? { branch } : {}),
    ...(channel ? { channel } : {}),
  };
};
