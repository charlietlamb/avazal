import { randomUUID } from "node:crypto";
import { refText } from "@avazal/triggers/schema/prompt";
import { Clock, DateTime, Duration, Effect, Layer, Option } from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { StoreUnavailable } from "../../schema/errors";
import { type FireId, type PersonId, TriggerId } from "../../schema/ids";
import {
  type LedgerTriggerDraft,
  type LedgerWhen,
  MAX_TRIGGERS,
  type TriggerUpdate,
} from "../../schema/trigger";
import {
  RunNotFound,
  RunNotRetryable,
  TriggerNotFound,
  TriggerQuotaReached,
  TriggerUnsupported,
} from "../../schema/trigger-errors";
import { PAST_MATCH_DAYS } from "../../schema/trigger-runs";
import { hashedId } from "../../store/event-version";
import { makeStoreMethods } from "../../store/store-methods";
import type { ViewerShape } from "../../store/viewer";
import { audienceOf } from "../../store/visible";
import { readWatermark } from "../../store/watermark";
import { typesOfWhen, unsupported } from "../catalogue";
import { firesOf } from "../decide";
import { destinationsOf, ME } from "../destinations";
import { SlackSender } from "../slack-sender";
import { TriggerStore } from "../trigger-store";
import { pastMatchesOf, runView, triggerView } from "../trigger-views";
import { candidates } from "./candidates";
import { chainRefs } from "./chain-refs";
import { type RunRow, retryRun, runRow, runRows } from "./runs-repository";
import {
  changeTrigger,
  deleteTrigger,
  insertTrigger,
  ownedTriggers,
} from "./trigger-repository";

const PREVIEW = "preview";

const ownerOf = (viewer: ViewerShape) =>
  viewer.person === undefined
    ? Effect.dieMessage("Triggers belong to a person")
    : Effect.succeed(viewer.person);

const supported = (when: LedgerWhen, condition?: string) => {
  const problems = when.sources.flatMap(unsupported);
  if (condition !== undefined) {
    problems.push("Semantic conditions aren't available in the Ledger yet.");
  }
  return problems.length === 0
    ? Effect.void
    : Effect.fail(
        new TriggerUnsupported({ problems, hint: problems.join(" ") })
      );
};

const OR = new Intl.ListFormat("en", { type: "disjunction" });

const slackDown = new StoreUnavailable({
  hint: "Slack didn't answer while listing the Avazal bot's channels; retry shortly",
});

const unpostable = (
  { refs = [] }: LedgerTriggerDraft,
  postable: ReadonlySet<string>
) => [...new Set(refs.filter(({ id }) => !postable.has(id)).map(refText))];

const notFound = (id: TriggerId) =>
  new TriggerNotFound({
    id,
    hint: "No trigger of yours has that id. List yours with triggers.list.",
  });

export const TriggerStoreLive = Layer.effect(
  TriggerStore,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const sender = yield* SlackSender;
    const { asViewer } = yield* makeStoreMethods("TriggerStore");

    const owned = (viewer: ViewerShape, id: TriggerId) =>
      Effect.flatMap(ownerOf(viewer), (owner) =>
        Effect.flatMap(ownedTriggers(db, viewer.orgId, owner, id), ([found]) =>
          found === undefined
            ? Effect.fail(notFound(id))
            : Effect.succeed(found)
        )
      );

    const channelsOf = (viewer: ViewerShape) =>
      Effect.flatMap(ownerOf(viewer), (ownerId) =>
        sender
          .channels({ orgId: viewer.orgId, ownerId })
          .pipe(Effect.mapError(() => slackDown))
      );

    const postable = (viewer: ViewerShape, draft: LedgerTriggerDraft) =>
      Effect.gen(function* () {
        if (destinationsOf(draft).every((to) => to === ME)) {
          return;
        }
        const found = yield* channelsOf(viewer);
        const problems = unpostable(draft, new Set(found.map(({ id }) => id)));
        if (problems.length > 0) {
          return yield* new TriggerUnsupported({
            problems,
            hint: `The Avazal bot isn't in ${OR.format(problems)}, so it can't post there.`,
          });
        }
      });

    const get = (id: TriggerId) =>
      asViewer("get", (viewer) => Effect.map(owned(viewer, id), triggerView));

    const channels = asViewer("channels", channelsOf);

    const list = asViewer("list", (viewer) =>
      Effect.flatMap(ownerOf(viewer), (owner) =>
        Effect.map(ownedTriggers(db, viewer.orgId, owner), (found) =>
          found.map(triggerView)
        )
      )
    );

    const create = (draft: LedgerTriggerDraft) =>
      asViewer("create", (viewer) =>
        Effect.gen(function* () {
          yield* supported(draft.when, draft.condition);
          yield* postable(viewer, draft);
          const owner = yield* ownerOf(viewer);
          const mine = yield* ownedTriggers(db, viewer.orgId, owner);
          if (mine.length >= MAX_TRIGGERS) {
            return yield* new TriggerQuotaReached({
              hint: `You have ${MAX_TRIGGERS} triggers. Delete one with triggers.delete first.`,
            });
          }
          const id = TriggerId.make(
            hashedId("trg", viewer.orgId, owner, randomUUID())
          );
          const now = new Date(yield* Clock.currentTimeMillis);
          yield* insertTrigger(db, viewer.orgId, {
            id,
            ownerId: owner,
            draft,
            enabled: true,
            now,
          });
          return triggerView(
            yield* Effect.catchTag(owned(viewer, id), "TriggerNotFound", (e) =>
              Effect.die(e)
            )
          );
        })
      );

    const update = ({ id, draft, enabled }: TriggerUpdate) =>
      asViewer("update", (viewer) =>
        Effect.gen(function* () {
          const found = yield* owned(viewer, id);
          if (draft !== undefined || enabled === true) {
            yield* supported(found.draft.when, found.draft.condition);
          }
          if (draft !== undefined) {
            yield* supported(draft.when, draft.condition);
            yield* postable(viewer, draft);
          }
          const now = new Date(yield* Clock.currentTimeMillis);
          yield* changeTrigger(db, viewer.orgId, id, {
            enabled: enabled ?? found.enabled,
            now,
            ...(draft === undefined ? {} : { draft }),
          });
          return triggerView(yield* owned(viewer, id));
        })
      );

    const remove = (id: TriggerId) =>
      asViewer("delete", (viewer) =>
        Effect.flatMap(owned(viewer, id), () =>
          deleteTrigger(db, viewer.orgId, id)
        )
      );

    const preview = (when: LedgerWhen) =>
      asViewer("preview", (viewer) =>
        Effect.gen(function* () {
          yield* supported(when);
          const owner = yield* ownerOf(viewer);
          const now = yield* Clock.currentTimeMillis;
          const since = new Date(
            now - Duration.toMillis(Duration.days(PAST_MATCH_DAYS))
          );
          const found = yield* candidates(
            db,
            audienceOf({ orgId: viewer.orgId, person: owner }),
            {
              after: 0,
              upTo: yield* readWatermark(db, viewer.orgId),
              since,
              types: typesOfWhen(when),
            }
          );
          const matched = pastMatchesOf(
            firesOf(
              [
                {
                  id: PREVIEW,
                  enabledAt: since,
                  sources: when.sources,
                  destinations: [ME],
                },
              ],
              found
            ),
            found
          );
          const chains = yield* chainRefs(
            db,
            viewer.orgId,
            owner,
            matched.map(({ workId }) => workId)
          );
          return {
            items: matched.flatMap(({ workId, eventId, at }) =>
              Option.toArray(Option.fromNullable(chains.get(workId))).map(
                (chain) => ({
                  chain,
                  eventId,
                  at: DateTime.unsafeFromDate(at),
                })
              )
            ),
          };
        })
      );

    const runsWithChains = (
      orgId: string,
      owner: PersonId,
      rows: readonly RunRow[]
    ) =>
      Effect.gen(function* () {
        const chains = yield* chainRefs(
          db,
          orgId,
          owner,
          rows.map(({ work_id }) => work_id)
        );
        const labels = new Map(
          (yield* ownedTriggers(db, orgId, owner)).flatMap(({ draft }) =>
            (draft.refs ?? []).map(({ id, label }) => [id, label] as const)
          )
        );
        return rows.flatMap((row) =>
          Option.toArray(Option.fromNullable(chains.get(row.work_id))).map(
            (chain) => runView(row, chain, labels.get(row.destination))
          )
        );
      });

    const runs = ({ triggerId }: { readonly triggerId?: TriggerId }) =>
      asViewer("runs", (viewer) =>
        Effect.gen(function* () {
          const owner = yield* ownerOf(viewer);
          const rows = yield* runRows(db, viewer.orgId, owner, triggerId);
          return yield* runsWithChains(viewer.orgId, owner, rows);
        })
      );

    const retry = (id: FireId) =>
      asViewer("retry", (viewer) =>
        Effect.gen(function* () {
          const owner = yield* ownerOf(viewer);
          const [before] = yield* runRow(db, viewer.orgId, owner, id);
          if (before === undefined) {
            return yield* new RunNotFound({
              id,
              hint: "No run of yours has that id. List them with runs.list.",
            });
          }
          if (!(yield* retryRun(db, viewer.orgId, owner, id))) {
            return yield* new RunNotRetryable({
              id,
              hint: "Only a run that wasn't sent can be retried. A message Slack may have delivered is never sent again.",
            });
          }
          const after = yield* runRow(db, viewer.orgId, owner, id);
          const [run] = yield* runsWithChains(viewer.orgId, owner, after);
          return run ?? (yield* Effect.dieMessage("retried run vanished"));
        })
      );

    return TriggerStore.of({
      list,
      channels,
      get,
      create,
      update,
      remove,
      preview,
      runs,
      retry,
    });
  })
);
