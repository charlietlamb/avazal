import { Connections } from "@avazal/agents/repositories/connections";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { isOpenInternal } from "@avazal/chat/domain/rosters";
import { permits } from "@avazal/schema/access/org-permissions";
import {
  type AgentPick,
  changesOf,
  markUndone,
  type RunView,
} from "@avazal/schema/agents/runs/run";
import type { ReceiptId } from "@avazal/schema/ambient/effects";
import type {
  DescribeInput,
  DescribeReply,
} from "@avazal/schema/ambient/triggers/describe";
import {
  AgentUnavailable,
  SharedKeyRequired,
  SharedListRoute,
  TriggerLimit,
  TriggerNotFound,
  UnknownTimeZone,
} from "@avazal/schema/ambient/triggers/errors";
import { itemListOf } from "@avazal/schema/ambient/triggers/item-list";
import {
  isPlaceId,
  type PromptRef,
} from "@avazal/schema/ambient/triggers/prompt";
import type { TriggerSkip } from "@avazal/schema/ambient/triggers/skip";
import {
  canRunTriggers,
  isPlaced,
  isPrivatePlace,
  itemListsOf,
  pickOf,
  readsOf,
  type Trigger,
  type TriggerDraft,
  type TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import type { RateLimited } from "@avazal/schema/errors";
import type { Member } from "@avazal/schema/principal";
import { namedZone } from "@avazal/triggers/schedules/schedule";
import { HttpApiError } from "@effect/platform";
import {
  Array as Arr,
  Clock,
  Config,
  Context,
  Effect,
  Layer,
  Option,
} from "effect";
import { keyProblem } from "../domain/triggers/key-problem";
import { isSharedId } from "../domain/triggers/routes";
import { TriggerDescriber } from "../ports/trigger-describer";
import { ReceiptStore, ReceiptStoreLive } from "../repositories/receipt-store";
import {
  TriggerRosters,
  TriggerRostersLive,
} from "../repositories/trigger-rosters";
import { TriggerSkips, TriggerSkipsLive } from "../repositories/trigger-skips";
import { TriggerStore } from "../repositories/trigger-store";
import { DescribeRateLimit } from "./describe-rate-limit";
import { TriggerNotices, TriggerNoticesLive } from "./trigger-notices";

type Forbidden = HttpApiError.Forbidden;

export interface TriggersShape {
  readonly create: (
    member: Member,
    draft: TriggerDraft
  ) => Effect.Effect<
    Trigger,
    | TriggerLimit
    | SharedKeyRequired
    | AgentUnavailable
    | SharedListRoute
    | UnknownTimeZone
    | Forbidden
  >;
  readonly describe: (
    member: Member,
    input: DescribeInput
  ) => Effect.Effect<DescribeReply, RateLimited>;
  readonly get: (
    member: Member,
    id: TriggerId
  ) => Effect.Effect<Trigger, TriggerNotFound>;
  readonly list: (member: Member) => Effect.Effect<readonly Trigger[]>;
  readonly pause: (
    member: Member,
    id: TriggerId
  ) => Effect.Effect<Trigger, TriggerNotFound | Forbidden>;
  readonly reconnect: (
    member: Member,
    id: TriggerId,
    agent: AgentPick
  ) => Effect.Effect<
    Trigger,
    TriggerNotFound | SharedKeyRequired | AgentUnavailable | Forbidden
  >;
  readonly remove: (
    member: Member,
    id: TriggerId
  ) => Effect.Effect<void, TriggerNotFound | Forbidden>;
  readonly runs: (member: Member) => Effect.Effect<readonly RunView[]>;
  readonly skips: (member: Member) => Effect.Effect<readonly TriggerSkip[]>;
  readonly toggle: (
    member: Member,
    id: TriggerId,
    enabled: boolean
  ) => Effect.Effect<
    Trigger,
    | TriggerNotFound
    | SharedKeyRequired
    | AgentUnavailable
    | UnknownTimeZone
    | Forbidden
  >;
  readonly update: (
    member: Member,
    id: TriggerId,
    draft: TriggerDraft
  ) => Effect.Effect<
    Trigger,
    | TriggerNotFound
    | SharedKeyRequired
    | AgentUnavailable
    | SharedListRoute
    | UnknownTimeZone
    | Forbidden
  >;
}

export class Triggers extends Context.Tag("@avazal/ambient/Triggers")<
  Triggers,
  TriggersShape
>() {}

const TriggersPerOrg = Config.integer("TRIGGERS_PER_ORG").pipe(
  Config.withDefault(50)
);

const notFound = () =>
  new TriggerNotFound({ message: "No trigger with that id is yours." });

const requireAvailable = ({ agent }: TriggerDraft) =>
  canRunTriggers(agent)
    ? Effect.void
    : Effect.fail(
        new AgentUnavailable({
          message: "The Avazal agent isn't available yet.",
        })
      );

const mayWrite = (member: Member, scope: TriggerScope, ownerId: string) =>
  scope === "team"
    ? permits(member.role, { agent: ["manage"] })
    : ownerId === member.userId;

export const requireWrite = (
  member: Member,
  scope: TriggerScope,
  ownerId: string
) =>
  mayWrite(member, scope, ownerId)
    ? Effect.void
    : Effect.fail(new HttpApiError.Forbidden());

const mentionedConversations = (refs: readonly PromptRef[]) =>
  refs.flatMap(({ id, kind }) => {
    if (kind === "channel") {
      return isPlaceId(id) ? [] : [id];
    }
    return kind === "list"
      ? Option.toArray(itemListOf(id)).map(
          ({ conversationId }) => conversationId
        )
      : [];
  });

const mentionsPrivatePlace = ({ refs = [], scope }: TriggerDraft) =>
  scope === "team" &&
  refs.some(({ id, kind }) => kind === "channel" && isPrivatePlace(id));

const draftPlaces = ({ refs = [], routes = [], when }: TriggerDraft) => {
  const placed = routes.filter(isPlaced);
  const watched = Arr.getSomes(itemListsOf(when).map(itemListOf)).map(
    ({ conversationId }) => conversationId
  );
  const reads = [...readsOf(when), ...watched, ...mentionedConversations(refs)];
  return {
    all: [...placed.map(({ conversationId }) => conversationId), ...reads],
    reads,
    lists: placed.flatMap((route) =>
      route._tag === "List" ? [route.conversationId] : []
    ),
    owned: placed.flatMap((route) =>
      route._tag === "List" || route.mode === "post"
        ? [route.conversationId]
        : []
    ),
  };
};

export const TriggersLive = Layer.effect(
  Triggers,
  Effect.gen(function* () {
    const store = yield* TriggerStore;
    const keys = yield* Connections;
    const runStore = yield* RunStore;
    const skips = yield* TriggerSkips;
    const limit = yield* TriggersPerOrg;
    const notices = yield* TriggerNotices;
    const describer = yield* TriggerDescriber;
    const describeLimit = yield* DescribeRateLimit;
    const rosters = yield* TriggerRosters;
    const receipts = yield* ReceiptStore;

    const requirePlaces = Effect.fn("Triggers.requirePlaces")(function* (
      member: Member,
      ownerId: string,
      draft: TriggerDraft
    ) {
      if (mentionsPrivatePlace(draft)) {
        return yield* new HttpApiError.Forbidden();
      }
      const { all, lists, owned, reads } = draftPlaces(draft);
      if (all.length === 0) {
        return;
      }
      const { loaded, joined } = yield* Effect.all(
        {
          loaded: rosters.load(member.organizationId, all),
          joined: rosters.joined(
            { organizationId: member.organizationId, userId: ownerId },
            [...owned, ...reads]
          ),
        },
        { concurrency: "unbounded" }
      );
      const isOpen = (id: string) => {
        const place = loaded.places.get(id);
        return place !== undefined && isOpenInternal(place, loaded.homeOrg);
      };
      if (lists.some((id) => isSharedId(loaded, id))) {
        return yield* new SharedListRoute({
          message: "A list route can't point at a shared channel.",
        });
      }
      if (
        !(
          all.every((id) => loaded.places.has(id)) &&
          owned.every((id) => joined.has(id)) &&
          reads.every((id) => isOpen(id) || joined.has(id))
        )
      ) {
        return yield* new HttpApiError.Forbidden();
      }
    });

    const requireZone = Effect.fn("Triggers.requireZone")(function* (
      ownerId: string
    ) {
      const name = yield* store.ownerZoneName(ownerId);
      if (name === null || Option.isSome(namedZone(name))) {
        return;
      }
      return yield* new UnknownTimeZone({
        message: `The owner's time zone "${name}" isn't a known IANA zone. Set one such as Europe/London, then save again.`,
      });
    });

    const askToTurnOn = (member: Member, saved: Trigger) =>
      member.agent === undefined
        ? Effect.void
        : Effect.flatMap(Clock.currentTimeMillis, (millis) =>
            notices.turnOn(member, saved, new Date(millis))
          );

    const requireAgent = Effect.fn("Triggers.requireAgent")(function* (
      member: Member,
      scope: TriggerScope,
      agent: AgentPick | null
    ) {
      const problem = keyProblem(yield* keys.list(member), scope, agent);
      if (Option.isNone(problem)) {
        return;
      }
      return yield* problem.value === "unavailable"
        ? new AgentUnavailable({
            message: "That agent isn't connected. Reconnect it and try again.",
          })
        : new SharedKeyRequired({
            message:
              "A team trigger needs a workspace key shared with the team.",
          });
    });

    const stored = (found: Effect.Effect<Option.Option<Trigger>>) =>
      Effect.flatMap(
        found,
        Option.match({
          onNone: () => Effect.fail(notFound()),
          onSome: Effect.succeed,
        })
      );

    const writable = (member: Member, id: TriggerId) =>
      stored(store.visible(member, id)).pipe(
        Effect.tap((found) => requireWrite(member, found.scope, found.ownerId))
      );

    const create = Effect.fn("Triggers.create")(function* (
      member: Member,
      draft: TriggerDraft
    ) {
      yield* requireAvailable(draft);
      yield* requireWrite(member, draft.scope, member.userId);
      yield* requireZone(member.userId);
      yield* requirePlaces(member, member.userId, draft);
      yield* requireAgent(member, draft.scope, pickOf(draft.agent));
      const saved = yield* store.insertWithin(
        member,
        draft,
        member.agent === undefined,
        limit
      );
      if (Option.isNone(saved)) {
        return yield* new TriggerLimit({
          message: `A workspace can have at most ${limit} triggers.`,
        });
      }
      yield* askToTurnOn(member, saved.value);
      return saved.value;
    });

    const update = Effect.fn("Triggers.update")(function* (
      member: Member,
      id: TriggerId,
      draft: TriggerDraft
    ) {
      yield* requireAvailable(draft);
      const existing = yield* writable(member, id);
      yield* requireWrite(member, draft.scope, existing.ownerId);
      yield* requireZone(existing.ownerId);
      yield* requirePlaces(member, existing.ownerId, draft);
      yield* requireAgent(member, draft.scope, pickOf(draft.agent));
      const saved = yield* stored(
        store.update(
          member.organizationId,
          id,
          draft,
          member.agent === undefined ? undefined : false
        )
      );
      if (existing.enabled) {
        yield* askToTurnOn(member, saved);
      }
      return saved;
    });

    const pause = Effect.fn("Triggers.pause")(function* (
      member: Member,
      id: TriggerId
    ) {
      yield* writable(member, id);
      return yield* stored(store.setEnabled(member.organizationId, id, false));
    });

    const toggle = Effect.fn("Triggers.toggle")(function* (
      member: Member,
      id: TriggerId,
      enabled: boolean
    ) {
      if (!enabled) {
        return yield* pause(member, id);
      }
      if (member.agent !== undefined) {
        return yield* new HttpApiError.Forbidden();
      }
      const existing = yield* writable(member, id);
      yield* requireZone(existing.ownerId);
      yield* requireAgent(member, existing.scope, pickOf(existing.agent));
      return yield* stored(store.setEnabled(member.organizationId, id, true));
    });

    const reconnect = Effect.fn("Triggers.reconnect")(function* (
      member: Member,
      id: TriggerId,
      agent: AgentPick
    ) {
      const existing = yield* writable(member, id);
      yield* requireAgent(member, existing.scope, agent);
      return yield* stored(store.repoint(member.organizationId, id, agent));
    });

    const remove = Effect.fn("Triggers.remove")(function* (
      member: Member,
      id: TriggerId
    ) {
      yield* writable(member, id);
      yield* store.remove(member.organizationId, id);
    });

    const withUndone = (organizationId: string, runs: readonly RunView[]) => {
      const ids = runs.flatMap((run) =>
        changesOf(run).map(({ receiptId }) => receiptId as ReceiptId)
      );
      return Effect.map(receipts.among(organizationId, ids), (found) => {
        const undone = new Set<string>(
          found.flatMap(({ id, undoneAt }) =>
            undoneAt === undefined ? [] : [id]
          )
        );
        return runs.map((run) => markUndone(run, (id) => undone.has(id)));
      });
    };

    const describe = Effect.fn("Triggers.describe")(function* (
      member: Member,
      input: DescribeInput
    ) {
      yield* describeLimit.check(member);
      return yield* describer.describe(member, input);
    });

    return Triggers.of({
      describe,
      list: (member) =>
        store.list(member).pipe(Effect.withSpan("Triggers.list")),
      get: (member, id) =>
        stored(store.visible(member, id)).pipe(Effect.withSpan("Triggers.get")),
      create,
      pause: (member, id) =>
        pause(member, id).pipe(Effect.annotateLogs({ triggerId: id })),
      runs: (member) =>
        store.list(member).pipe(
          Effect.flatMap((visible) =>
            runStore.listForTriggers(
              member.organizationId,
              visible.map(({ id }) => id)
            )
          ),
          Effect.flatMap((runs) => withUndone(member.organizationId, runs)),
          Effect.withSpan("Triggers.runs")
        ),
      skips: (member) =>
        store.list(member).pipe(
          Effect.flatMap((visible) =>
            skips.list(
              member.organizationId,
              visible.map(({ id }) => id)
            )
          ),
          Effect.withSpan("Triggers.skips")
        ),
      update: (member, id, draft) =>
        update(member, id, draft).pipe(Effect.annotateLogs({ triggerId: id })),
      toggle: (member, id, enabled) =>
        toggle(member, id, enabled).pipe(
          Effect.annotateLogs({ triggerId: id })
        ),
      reconnect: (member, id, agent) =>
        reconnect(member, id, agent).pipe(
          Effect.annotateLogs({ triggerId: id })
        ),
      remove: (member, id) =>
        remove(member, id).pipe(Effect.annotateLogs({ triggerId: id })),
    });
  })
).pipe(
  Layer.provide([
    ReceiptStoreLive,
    TriggerNoticesLive,
    TriggerRostersLive,
    TriggerSkipsLive,
  ])
);
