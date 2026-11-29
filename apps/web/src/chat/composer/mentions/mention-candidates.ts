import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Conversation, Member, Usergroup } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { BroadcastRange } from "@avazal/schema/chat/messages/rich-text";
import type { PaneSummary } from "@avazal/schema/refs/object-summary";
import {
  isChannel,
  suggestionKey,
  type TokenSuggestion,
} from "@/chat/composer/mentions/autocomplete";

const DAY = 86_400_000;
const AFFINITY_WEIGHT = 1.5;
const AFFINITY_HALF = 2;
const RECENCY_WEIGHT = 0.5;

const HALF_LIFE_DAYS = {
  channel: 30,
  event: 3,
  mail: 7,
  run: 3,
} as const;

export interface MentionSignals {
  readonly affinity: ReadonlyMap<string, number>;
  readonly band: (member: Member) => number;
  readonly now: number;
  readonly outside: (member: Member) => boolean;
  readonly speakers: ReadonlyMap<ExternalId, number>;
}

export interface MentionSources {
  readonly broadcasts: readonly BroadcastRange[];
  readonly channels: Iterable<Conversation>;
  readonly groups: readonly Usergroup[];
  readonly members: readonly Member[];
  readonly objects: readonly PaneSummary[];
  readonly runs: readonly RunView[];
}

export interface Candidate {
  readonly band: number;
  readonly boost: number;
  readonly labels: readonly (string | null)[];
  readonly suggestion: TokenSuggestion;
}

const recency = (at: number | null, now: number, halfLifeDays: number) =>
  at === null
    ? 0
    : RECENCY_WEIGHT * 0.5 ** (Math.abs(now - at) / (halfLifeDays * DAY));

const affinityOf = (signals: MentionSignals, suggestion: TokenSuggestion) => {
  const score = signals.affinity.get(suggestionKey(suggestion)) ?? 0;
  return (AFFINITY_WEIGHT * score) / (score + AFFINITY_HALF);
};

const objectAt = (summary: PaneSummary): readonly [number | null, number] => {
  switch (summary._tag) {
    case "MailThread":
      return [summary.lastAt.getTime(), HALF_LIFE_DAYS.mail];
    case "CalendarEvent":
      return [
        summary.time._tag === "Timed"
          ? summary.time.start.getTime()
          : Date.parse(summary.time.startDate),
        HALF_LIFE_DAYS.event,
      ];
    default:
      return [null, 1];
  }
};

const candidate = (
  suggestion: TokenSuggestion,
  labels: readonly (string | null)[],
  boost = 0,
  band = 0
): Candidate => ({ suggestion, labels, boost, band });

const withAffinity = (
  suggestion: TokenSuggestion,
  labels: readonly (string | null)[],
  signals: MentionSignals,
  extra = 0
) => candidate(suggestion, labels, affinityOf(signals, suggestion) + extra);

const memberCandidate = (member: Member, signals: MentionSignals) => {
  const suggestion: TokenSuggestion = {
    kind: "member",
    member,
    outside: signals.outside(member),
  };
  return {
    ...withAffinity(
      suggestion,
      [member.name, member.displayName, member.email?.split("@")[0] ?? null],
      signals,
      signals.speakers.get(member.externalId) ?? 0
    ),
    band: signals.band(member),
  };
};

export const memberCandidates = (
  members: readonly Member[],
  signals: MentionSignals
): readonly Candidate[] =>
  members
    .filter((member) => !member.deleted)
    .map((member) => memberCandidate(member, signals));

export const otherCandidates = (
  sources: Omit<MentionSources, "members">,
  signals: MentionSignals
): readonly Candidate[] => [
  ...sources.groups
    .filter((group) => !group.disabled)
    .map((group) =>
      withAffinity(
        { kind: "group", group },
        [group.handle, group.name],
        signals
      )
    ),
  ...[...sources.channels]
    .filter(isChannel)
    .map((conversation) =>
      withAffinity(
        { kind: "channel", conversation },
        [conversation.name],
        signals,
        recency(
          conversation.latestMessageAt?.getTime() ?? null,
          signals.now,
          HALF_LIFE_DAYS.channel
        )
      )
    ),
  ...sources.objects.map((summary) => {
    const [at, halfLife] = objectAt(summary);
    return candidate(
      { kind: "object", summary },
      [summary.title],
      recency(at, signals.now, halfLife)
    );
  }),
  ...sources.runs.map((run) =>
    candidate(
      { kind: "run", run },
      [run.title],
      recency(run.updatedAt.getTime(), signals.now, HALF_LIFE_DAYS.run)
    )
  ),
  ...sources.broadcasts.map((range) =>
    candidate({ kind: "broadcast", range }, [range])
  ),
];

export const mentionCandidates = (
  sources: MentionSources,
  signals: MentionSignals
): readonly Candidate[] => [
  ...memberCandidates(sources.members, signals),
  ...otherCandidates(sources, signals),
];
