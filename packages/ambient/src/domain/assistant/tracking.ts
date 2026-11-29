import type {
  TrackingRef,
  TrackingRow,
} from "@avazal/chat/repositories/messages/chat-tracking";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import {
  type ReactionSignalEvent,
  type ReactionSignals,
  ReactionSignalEvent as SignalEvents,
} from "@avazal/schema/assistant/home";
import type {
  ReactionTriggers,
  ReactionVerb,
} from "@avazal/schema/assistant/reactions";
import type {
  TrackingView,
  TrackStage,
} from "@avazal/schema/assistant/tracking";
import { MemberId } from "@avazal/schema/principal";
import { Array as Arr, DateTime, Match, Option, Record, Schema } from "effect";

export type TrackEvent =
  | { readonly _tag: "Claimed"; readonly by: MemberId }
  | { readonly _tag: "Released"; readonly by: MemberId }
  | { readonly _tag: "Started"; readonly by: MemberId; readonly runId: string }
  | { readonly _tag: "Watched" }
  | { readonly _tag: "Done" }
  | {
      readonly _tag: "Linked";
      readonly pullRequest: {
        readonly url: string;
        readonly number: number;
        readonly repo: string;
      };
    }
  | { readonly _tag: "IssueLinked"; readonly issueId: string }
  | { readonly _tag: "RunLinked"; readonly runId: string }
  | { readonly _tag: "Shipped"; readonly at: Date }
  | { readonly _tag: "Told"; readonly at: Date; readonly draftId: string };

export interface TrackingKey extends TrackingRef {
  readonly workspaceId: string;
}

export interface RunFacts {
  readonly failed: boolean;
  readonly working: boolean;
}

export interface SignalPlace {
  readonly botInChannel: boolean;
  readonly shared: boolean;
}

export interface SignalReaction {
  readonly as: "user" | "bot";
  readonly emoji: string;
  readonly event: ReactionSignalEvent;
  readonly on: boolean;
}

export type SignalState = Readonly<Record<ReactionSignalEvent, boolean>>;

const opened = (key: TrackingKey, now: Date): TrackingRow => ({
  ...key,
  state: "open",
  ownerMemberId: null,
  requesterMemberId: null,
  source: "reaction",
  nudgeAt: null,
  runId: null,
  workItemId: null,
  linearIssueId: null,
  pullRequestUrl: null,
  pullRequestNumber: null,
  repo: null,
  draftId: null,
  shippedAt: null,
  toldAt: null,
  toldMessageId: null,
  openedAt: now,
  closedAt: null,
  updatedAt: now,
});

const claimedBy = (row: TrackingRow, by: MemberId): TrackingRow =>
  row.ownerMemberId === null || row.state === "open"
    ? { ...row, state: "claimed", ownerMemberId: by, closedAt: null }
    : row;

const comparable = (row: TrackingRow) =>
  JSON.stringify({ ...row, updatedAt: null });

const step = (row: TrackingRow, event: TrackEvent, now: Date): TrackingRow =>
  Match.value(event).pipe(
    Match.tagsExhaustive({
      Claimed: ({ by }) => claimedBy(row, by),
      Released: ({ by }) =>
        row.ownerMemberId === by && row.state === "claimed"
          ? { ...row, state: "open", ownerMemberId: null }
          : row,
      Started: ({ by, runId }) => ({ ...claimedBy(row, by), runId }),
      Watched: () => row,
      Done: () =>
        row.state === "done" ? row : { ...row, state: "done", closedAt: now },
      Linked: ({ pullRequest }) => ({
        ...row,
        pullRequestUrl: pullRequest.url,
        pullRequestNumber: pullRequest.number,
        repo: pullRequest.repo,
      }),
      IssueLinked: ({ issueId }) => ({ ...row, linearIssueId: issueId }),
      RunLinked: ({ runId }) => ({ ...row, runId }),
      Shipped: ({ at }) =>
        row.shippedAt === null ? { ...row, shippedAt: at } : row,
      Told: ({ at, draftId }) =>
        row.toldAt === null && row.shippedAt !== null && at >= row.shippedAt
          ? { ...row, toldAt: at, draftId }
          : row,
    })
  );

const opensRow = (event: TrackEvent) =>
  event._tag === "Claimed" ||
  event._tag === "Started" ||
  event._tag === "Watched";

export const advance = (
  key: TrackingKey,
  before: Option.Option<TrackingRow>,
  event: TrackEvent,
  now: Date
): Option.Option<TrackingRow> =>
  Option.match(before, {
    onNone: () =>
      opensRow(event)
        ? Option.some(step(opened(key, now), event, now))
        : Option.none(),
    onSome: (row) => {
      const after = step(row, event, now);
      return comparable(after) === comparable(row)
        ? Option.none()
        : Option.some({ ...after, updatedAt: now });
    },
  });

export const stageOf = (row: TrackingRow): TrackStage => {
  if (row.state === "done") {
    return "done";
  }
  if (row.toldAt !== null) {
    return "told";
  }
  if (row.shippedAt !== null) {
    return "shipped";
  }
  return row.state === "claimed" ? "claimed" : "open";
};

export const signalStateOf = (
  row: Option.Option<TrackingRow>,
  run: RunFacts,
  watching: boolean
): SignalState => {
  const claimed = Option.exists(
    row,
    ({ ownerMemberId, state }) => ownerMemberId !== null && state !== "open"
  );
  return {
    claimed,
    working: claimed && run.working,
    shipped: Option.exists(row, ({ shippedAt }) => shippedAt !== null),
    failed: claimed && run.failed,
    watching,
  };
};

export const NO_SIGNALS: SignalState = {
  claimed: false,
  working: false,
  shipped: false,
  failed: false,
  watching: false,
};

export const signalsFor = (
  from: SignalState,
  to: SignalState,
  prefs: ReactionSignals,
  place: SignalPlace
): readonly SignalReaction[] =>
  Arr.filterMap(SignalEvents.literals, (event) => {
    const signal = prefs[event];
    const wanted =
      from[event] !== to[event] &&
      signal.enabled &&
      (!place.shared || signal.sharedChannels) &&
      (signal.as === "user" || place.botInChannel);
    return wanted
      ? Option.some({
          event,
          emoji: signal.emoji,
          as: signal.as,
          on: to[event],
        })
      : Option.none();
  });

export const verbOf = (
  triggers: ReactionTriggers,
  emoji: string
): Option.Option<ReactionVerb> =>
  Option.map(
    Arr.findFirst(Record.toEntries(triggers), ([, value]) => value === emoji),
    ([verb]) => verb
  );

const decodeRunId = Schema.decodeUnknownOption(AgentRunId);
const decodeMemberId = Schema.decodeUnknownOption(MemberId);

export const viewOf = (row: TrackingRow, working: boolean): TrackingView => {
  const runId = decodeRunId(row.runId);
  const owner = decodeMemberId(row.ownerMemberId);
  return {
    ref: {
      source: "chat",
      conversationId: row.conversationId,
      id: row.messageId,
    },
    stage: stageOf(row),
    working,
    ...(Option.isSome(owner) ? { owner: owner.value } : {}),
    ...(Option.isSome(runId) ? { runId: runId.value } : {}),
    ...(row.pullRequestUrl !== null &&
    row.pullRequestNumber !== null &&
    row.repo !== null
      ? {
          pullRequest: {
            url: row.pullRequestUrl,
            number: row.pullRequestNumber,
            repo: row.repo,
            merged: row.shippedAt !== null,
          },
        }
      : {}),
    ...(row.linearIssueId === null
      ? {}
      : { issue: { identifier: row.linearIssueId } }),
    ...(row.draftId === null
      ? {}
      : {
          draft: {
            draftId: row.draftId,
            ...(row.toldAt === null
              ? {}
              : { sentAt: DateTime.unsafeFromDate(row.toldAt) }),
          },
        }),
  };
};

export const listedView = (
  view: TrackingView,
  viewer: { readonly memberId: string },
  names: ReadonlyMap<string, string>
): TrackingView => {
  const ownerName =
    view.owner === undefined ? undefined : names.get(view.owner);
  return {
    ...view,
    mine: view.owner === viewer.memberId,
    ...(ownerName === undefined ? {} : { ownerName }),
  };
};
