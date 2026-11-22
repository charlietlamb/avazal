import { charlie, type StoryContact, team } from "@avazal/fixtures/story";
import type { Duration } from "effect";
import type {
  Person,
  SeedDraft,
  SeedMessage,
  SeedThread,
  Triage,
} from "../../seed-case";

export type Speaker = "in" | "out" | keyof typeof team;
export type Turn = readonly [
  speaker: Speaker,
  ago: Duration.DurationInput,
  text: string,
];

export interface ConvoOptions {
  readonly archived?: boolean;
  readonly cc?: readonly Person[];
  readonly draft?: SeedDraft;
  readonly key?: string;
  readonly tab?: Triage;
  readonly unread?: boolean;
  readonly with?: readonly StoryContact[];
}

const first = (who: Person) => who.name.split(" ")[0] ?? who.name;

const envelope = (
  who: StoryContact,
  options: ConvoOptions,
  speaker: Speaker
) => {
  const others = options.with ?? [];
  if (speaker === "in") {
    return {
      from: who,
      to: [charlie],
      cc: [...others, ...(options.cc ?? [])],
    };
  }
  if (speaker === "out") {
    return { from: charlie, to: [who, ...others], cc: options.cc };
  }
  return { from: team[speaker], to: [who, ...others], cc: [charlie] };
};

const message = (
  who: StoryContact,
  options: ConvoOptions,
  [speaker, ago, text]: Turn,
  unread: boolean
): SeedMessage => {
  const route = envelope(who, options, speaker);
  const recipient = speaker === "in" ? charlie : who;
  return {
    ...route,
    ago,
    unread,
    text: `Hi ${first(recipient)},\n\n${text}\n\n${first(route.from)}`,
  };
};

export const convo = (
  who: StoryContact,
  subject: string,
  turns: readonly Turn[],
  options: ConvoOptions = {}
): SeedThread => {
  const last = turns.at(-1);
  return {
    subject,
    key: options.key,
    archived: options.archived,
    draft: options.draft,
    triage: options.tab ?? (last?.[0] === "in" ? "needs_reply" : "other"),
    messages: turns.map((turn, index) =>
      message(
        who,
        options,
        turn,
        options.unread === true && index === turns.length - 1
      )
    ),
  };
};

export type InternalTurn = readonly [
  speaker: keyof typeof team | "charlie",
  ago: Duration.DurationInput,
  text: string,
];

const people = { charlie, ...team };

export const huddle = (
  subject: string,
  members: readonly (keyof typeof people)[],
  turns: readonly InternalTurn[],
  options: Pick<ConvoOptions, "draft" | "tab" | "unread"> = {}
): SeedThread => {
  const last = turns.at(-1);
  return {
    subject,
    draft: options.draft,
    triage:
      options.tab ??
      (last !== undefined && last[0] !== "charlie" ? "needs_reply" : "other"),
    messages: turns.map(([speaker, ago, text], index) => {
      const sender = people[speaker];
      const [primary, ...rest] = members
        .filter((member) => member !== speaker)
        .map((member) => people[member]);
      const isLast = index === turns.length - 1;
      return {
        from: sender,
        to: primary === undefined ? [] : [primary],
        cc: rest,
        ago,
        unread: options.unread === true && isLast && speaker !== "charlie",
        text: `${text}\n\n${first(sender)}`,
      };
    }),
  };
};
