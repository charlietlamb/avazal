import { HarnessKeys } from "@avazal/agents/repositories/harness-keys";
import { stateOf } from "@avazal/agents/repositories/run-rows";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { RunControl } from "@avazal/agents/services/run-control";
import { SlackSurfaces } from "@avazal/chat/ports/slack-surfaces";
import { ChatPreferencesStore } from "@avazal/chat/repositories/chat-preferences";
import { ChatReads } from "@avazal/chat/repositories/chat-reads";
import { viewerOf } from "@avazal/chat/repositories/db/viewer";
import {
  ChatTracking,
  type TrackingRow,
} from "@avazal/chat/repositories/messages/chat-tracking";
import { ChatWrites } from "@avazal/chat-sync/services/writes/chat-writes";
import { Database } from "@avazal/db/client";
import { isFinal } from "@avazal/schema/agents/runs/events";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { AgentUnavailable } from "@avazal/schema/ambient/triggers/errors";
import type { AskBlockRef } from "@avazal/schema/assistant/intent";
import { TrackingNotFound } from "@avazal/schema/assistant/tracking";
import {
  toConversationId,
  toExternalId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import type { DefaultAgent } from "@avazal/schema/chat/messages/saved";
import { type Member, type Session, UserId } from "@avazal/schema/principal";
import type { BotMessage } from "@avazal/schema/slack/messages";
import {
  Array as Arr,
  Clock,
  Context,
  DateTime,
  Effect,
  Layer,
  Option,
  Schema,
} from "effect";
import {
  advance,
  listedView,
  type RunFacts,
  signalStateOf,
  signalsFor,
  type TrackEvent,
  type TrackingKey,
  viewOf,
} from "../../domain/assistant/tracking";
import {
  askDraft,
  pickerMessage,
  pullRequestOf,
  refusalMessage,
} from "../../domain/assistant/tracking-draft";
import type { TrackRun } from "../../domain/jobs";
import { AmbientQueue } from "../../ports/ambient-queue";
import { Tracking, type TrackingLink } from "./tracking";

export class TrackingVerbs extends Context.Tag("@avazal/ambient/TrackingVerbs")<
  TrackingVerbs,
  {
    readonly release: (actor: Member, ref: MessageRef) => Effect.Effect<void>;
    readonly watch: (actor: Member, ref: MessageRef) => Effect.Effect<void>;
    readonly done: (actor: Member, ref: MessageRef) => Effect.Effect<void>;
    readonly settled: (job: TrackRun) => Effect.Effect<void>;
    readonly refused: (
      actor: Member,
      ref: MessageRef,
      reason: string
    ) => Effect.Effect<void>;
  }
>() {}

const notTracked = () =>
  new TrackingNotFound({ message: "Nothing is tracked on that message yet." });

const notOwner = () =>
  new TrackingNotFound({
    message: "Only the person who claimed this ask can link it.",
  });

const noAvazalAgent = () =>
  new AgentUnavailable({
    message: "The Avazal agent isn't available yet. Pick a connected agent.",
  });

const decodeRunId = Schema.decodeUnknownOption(AgentRunId);

const linkEvent = (link: TrackingLink): Option.Option<TrackEvent> => {
  if ("runId" in link) {
    return Option.some({ _tag: "RunLinked", runId: link.runId });
  }
  if ("linearIssueId" in link) {
    return Option.some({ _tag: "IssueLinked", issueId: link.linearIssueId });
  }
  return Option.map(pullRequestOf(link.pullRequestUrl), (pullRequest) => ({
    _tag: "Linked",
    pullRequest,
  }));
};

const makeTracking = Effect.gen(function* () {
  const db = yield* Database;
  const store = yield* ChatTracking;
  const writes = yield* ChatWrites;
  const preferences = yield* ChatPreferencesStore;
  const runs = yield* RunStore;
  const control = yield* RunControl;
  const reads = yield* ChatReads;
  const keys = yield* HarnessKeys;
  const queue = yield* AmbientQueue;
  const surfaces = yield* Effect.serviceOption(SlackSurfaces);

  const runFacts = (row: Option.Option<TrackingRow>) =>
    Option.match(
      Option.flatMap(row, ({ runId }) => decodeRunId(runId)),
      {
        onNone: () =>
          Effect.succeed<RunFacts>({ working: false, failed: false }),
        onSome: (runId) =>
          Effect.map(runs.row(runId), (found) =>
            Option.match(found, {
              onNone: (): RunFacts => ({ working: false, failed: false }),
              onSome: (run): RunFacts => {
                const state = stateOf(run);
                return {
                  working: !isFinal(state),
                  failed: state === "failed",
                };
              },
            })
          ),
      }
    );

  const react = (
    owner: Session,
    row: TrackingRow,
    emoji: string,
    on: boolean
  ) =>
    writes
      .react(
        owner,
        {
          conversationId: toConversationId(row.conversationId),
          messageId: toExternalId(row.messageId),
        },
        emoji,
        on
      )
      .pipe(
        Effect.catchAll((error) =>
          Effect.logWarning("tracking signal reaction failed").pipe(
            Effect.annotateLogs({ error: error._tag, emoji })
          )
        )
      );

  const signal = (
    before: Option.Option<TrackingRow>,
    after: TrackingRow,
    facts: { readonly before: RunFacts; readonly after: RunFacts },
    shared: boolean,
    watching: boolean
  ) =>
    Effect.gen(function* () {
      const owner = yield* store.ownerOf(
        after.ownerMemberId === null
          ? Option.getOrElse(before, () => after)
          : after
      );
      if (Option.isNone(owner)) {
        return;
      }
      const { reactionSignals } = yield* preferences.get(owner.value);
      const reactions = signalsFor(
        signalStateOf(before, facts.before, false),
        signalStateOf(Option.some(after), facts.after, watching),
        reactionSignals,
        { shared, botInChannel: false }
      );
      yield* Effect.forEach(
        reactions.filter(({ as }) => as === "user"),
        ({ emoji, on }) => react(owner.value, after, emoji, on),
        { discard: true }
      );
    });

  const refreshHome = (row: TrackingRow) =>
    Effect.flatMap(store.ownerOf(row), (owner) =>
      Option.match(owner, {
        onNone: () => Effect.void,
        onSome: ({ userId }) =>
          queue
            .enqueue([{ _tag: "RefreshHome", userId: UserId.make(userId) }])
            .pipe(
              Effect.catchAllCause((cause) =>
                Effect.logWarning("home refresh enqueue failed", cause)
              )
            ),
      })
    );

  const apply = (
    organizationId: string,
    ref: MessageRef,
    event: TrackEvent,
    options: {
      readonly signal: boolean;
      readonly watching?: boolean;
      readonly wasWorking?: boolean;
    }
  ) =>
    Effect.gen(function* () {
      const place = yield* store.placeOf(organizationId, ref.conversationId);
      if (Option.isNone(place)) {
        return yield* notTracked();
      }
      const key: TrackingKey = {
        organizationId,
        conversationId: ref.conversationId,
        messageId: ref.id,
        workspaceId: place.value.workspaceId,
      };
      const now = new Date(yield* Clock.currentTimeMillis);
      const { before, after } = yield* store.change(key, (current) =>
        advance(key, current, event, now)
      );
      const current = Option.orElse(after, () => before);
      if (Option.isNone(current)) {
        return yield* notTracked();
      }
      const latestFacts = yield* runFacts(current);
      const facts = {
        before:
          options.wasWorking === undefined
            ? yield* runFacts(before)
            : { working: options.wasWorking, failed: false },
        after: latestFacts,
      };
      const settledRun = facts.before.working !== facts.after.working;
      if (Option.isSome(after) || settledRun) {
        if (options.signal || options.watching === true) {
          yield* signal(
            before,
            current.value,
            facts,
            place.value.shared,
            options.watching ?? false
          );
        }
        yield* refreshHome(current.value);
      }
      return viewOf(current.value, facts.after.working);
    }).pipe(
      Effect.annotateLogs({
        conversationId: ref.conversationId,
        messageId: ref.id,
        event: event._tag,
      })
    );

  const askOf = (actor: Member, ref: MessageRef) =>
    Effect.gen(function* () {
      const conversationId = toConversationId(ref.conversationId);
      const arrived = yield* reads.arrived(actor, conversationId, [
        toExternalId(ref.id),
      ]);
      const message = Option.flatMap(arrived, ({ messages }) =>
        Arr.head(messages)
      );
      if (Option.isNone(message)) {
        return Option.none();
      }
      const page = yield* reads.replies(
        actor,
        conversationId,
        message.value.thread?.rootId ?? message.value.id
      );
      return Option.map(page, (found) => ({
        message: message.value,
        page: found,
      }));
    });

  const directMessage = (
    actor: Member,
    ref: MessageRef,
    message: (ask: AskBlockRef) => Effect.Effect<BotMessage>
  ) =>
    Effect.gen(function* () {
      if (Option.isNone(surfaces)) {
        return yield* Effect.logInfo("no slack surfaces for a direct message");
      }
      const conversationId = toConversationId(ref.conversationId);
      const viewer = yield* Effect.promise(() =>
        viewerOf(db, actor, conversationId)
      );
      if (viewer === undefined || viewer.workspace.provider !== "slack") {
        return yield* Effect.logInfo("no slack account for a direct message");
      }
      yield* surfaces.value
        .postBlocks(
          {
            workspaceId: toWorkspaceId(viewer.workspace.id),
            userExternalId: viewer.memberId,
          },
          yield* message({ conversationId, messageId: toExternalId(ref.id) })
        )
        .pipe(
          Effect.catchAll((error) =>
            Effect.logWarning("direct message failed").pipe(
              Effect.annotateLogs({ error: error._tag })
            )
          )
        );
    });

  const offerPicker = (actor: Member, ref: MessageRef) =>
    directMessage(actor, ref, (ask) =>
      Effect.map(keys.list(actor), (listed) =>
        pickerMessage(
          ask,
          listed.filter(({ status }) => status === "ok")
        )
      )
    );

  const launch = (actor: Member, ref: MessageRef, agent: DefaultAgent) =>
    Effect.gen(function* () {
      if (agent === "avazal") {
        return yield* noAvazalAgent();
      }
      const ask = yield* askOf(actor, ref);
      if (Option.isNone(ask)) {
        return yield* notTracked();
      }
      const run = yield* control
        .start(actor, askDraft(agent, ask.value.page, ask.value.message))
        .pipe(
          Effect.mapError(
            (error) => new AgentUnavailable({ message: error.message })
          )
        );
      return yield* apply(
        actor.organizationId,
        ref,
        { _tag: "Started", by: actor.memberId, runId: run.id },
        { signal: true }
      );
    });

  const tracking = Tracking.of({
    claim: (actor, ref, options) =>
      apply(
        actor.organizationId,
        ref,
        { _tag: "Claimed", by: actor.memberId },
        options
      ).pipe(Effect.withSpan("Tracking.claim")),
    startRun: (actor, ref, agent) =>
      Effect.gen(function* () {
        if (Option.isSome(agent)) {
          yield* preferences.set(actor, { defaultAgent: agent.value });
          return yield* launch(actor, ref, agent.value);
        }
        const { defaultAgent } = yield* preferences.get(actor);
        if (defaultAgent !== null) {
          return yield* launch(actor, ref, defaultAgent);
        }
        yield* offerPicker(actor, ref);
        return yield* apply(
          actor.organizationId,
          ref,
          { _tag: "Watched" },
          { signal: false }
        );
      }).pipe(Effect.withSpan("Tracking.startRun")),
    link: (actor, ref, link) =>
      Effect.gen(function* () {
        const event = linkEvent(link);
        if (Option.isNone(event)) {
          return yield* notTracked();
        }
        const row = yield* store.findByRef(ref);
        if (Option.isNone(row)) {
          return yield* notTracked();
        }
        if (row.value.ownerMemberId !== actor.memberId) {
          return yield* notOwner();
        }
        return yield* apply(row.value.organizationId, ref, event.value, {
          signal: true,
        });
      }).pipe(Effect.withSpan("Tracking.link")),
    shipped: (ref, at) =>
      Effect.flatMap(store.findByRef(ref), (row) =>
        Option.match(row, {
          onNone: () => Effect.fail(notTracked()),
          onSome: ({ organizationId }) =>
            apply(
              organizationId,
              ref,
              { _tag: "Shipped", at: DateTime.toDate(at) },
              { signal: true }
            ),
        })
      ).pipe(Effect.withSpan("Tracking.shipped")),
    told: (ref, draftId) =>
      Effect.gen(function* () {
        const row = yield* store.findByRef(ref);
        if (Option.isNone(row)) {
          return yield* notTracked();
        }
        const at = new Date(yield* Clock.currentTimeMillis);
        return yield* apply(
          row.value.organizationId,
          ref,
          { _tag: "Told", at, draftId },
          { signal: true }
        );
      }).pipe(Effect.withSpan("Tracking.told")),
    list: (viewer, conversationId) =>
      Effect.gen(function* () {
        const rows = yield* Option.match(conversationId, {
          onNone: () => store.owned(viewer.organizationId, viewer.memberId),
          onSome: (id) =>
            Effect.flatMap(
              Effect.promise(() => viewerOf(db, viewer, id)),
              (member) =>
                member === undefined
                  ? Effect.succeed([])
                  : store.inConversation(viewer.organizationId, id)
            ),
        });
        const names = yield* store.ownerNames(
          viewer.organizationId,
          Arr.dedupe(
            Arr.filterMap(rows, ({ ownerMemberId }) =>
              Option.fromNullable(ownerMemberId)
            )
          )
        );
        return yield* Effect.forEach(rows, (row) =>
          Effect.map(runFacts(Option.some(row)), ({ working }) =>
            listedView(viewOf(row, working), viewer, names)
          )
        );
      }).pipe(Effect.withSpan("Tracking.list")),
  });

  const quietly = (effect: Effect.Effect<unknown, TrackingNotFound>) =>
    effect.pipe(
      Effect.catchTag("TrackingNotFound", () =>
        Effect.logInfo("nothing tracked for that verb")
      ),
      Effect.asVoid
    );

  const settled = ({ organizationId, runId }: TrackRun) =>
    Effect.gen(function* () {
      const rows = yield* store.byRun(runId);
      const pulls = Arr.isEmptyReadonlyArray(rows)
        ? []
        : Arr.flatMap(
            (yield* runs.eventsOf(organizationId, [runId])).get(runId) ?? [],
            ({ event }) =>
              event._tag === "PullRequest"
                ? Option.toArray(pullRequestOf(event.url))
                : []
          );
      yield* Effect.forEach(
        rows,
        (row) => {
          const ref: MessageRef = {
            source: "chat",
            conversationId: row.conversationId,
            id: row.messageId,
          };
          const latest = Arr.last(pulls);
          const event: TrackEvent = Option.match(latest, {
            onNone: () => ({ _tag: "RunLinked", runId }),
            onSome: (pullRequest) => ({ _tag: "Linked", pullRequest }),
          });
          return quietly(
            apply(row.organizationId, ref, event, {
              signal: true,
              wasWorking: true,
            })
          );
        },
        { discard: true }
      );
    }).pipe(Effect.withSpan("TrackingVerbs.settled"));

  const verbs = TrackingVerbs.of({
    release: (actor, ref) =>
      quietly(
        apply(
          actor.organizationId,
          ref,
          { _tag: "Released", by: actor.memberId },
          { signal: true }
        )
      ).pipe(Effect.withSpan("TrackingVerbs.release")),
    watch: (actor, ref) =>
      quietly(
        apply(
          actor.organizationId,
          ref,
          { _tag: "Watched" },
          { signal: false, watching: true }
        )
      ).pipe(Effect.withSpan("TrackingVerbs.watch")),
    done: (actor, ref) =>
      quietly(
        apply(actor.organizationId, ref, { _tag: "Done" }, { signal: true })
      ).pipe(Effect.withSpan("TrackingVerbs.done")),
    settled,
    refused: (actor, ref, reason) =>
      directMessage(actor, ref, () =>
        Effect.succeed(refusalMessage(reason))
      ).pipe(Effect.withSpan("TrackingVerbs.refused")),
  });

  return Context.make(Tracking, tracking).pipe(
    Context.add(TrackingVerbs, verbs)
  );
});

export const TrackingLive = Layer.effectContext(makeTracking);
