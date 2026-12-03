import { Billing } from "@avazal/billing/ports/billing";
import { permits } from "@avazal/schema/access/org-permissions";
import type { ShadowRow } from "@avazal/schema/ambient/api";
import type {
  Classification,
  MessageRef,
  Priority,
} from "@avazal/schema/ambient/classification";
import type { FiredAt } from "@avazal/schema/ambient/triggers/fired";
import {
  itemListsOf,
  type Trigger,
} from "@avazal/schema/ambient/triggers/trigger";
import { toConversationId, toExternalId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import { HttpApiError } from "@effect/platform";
import {
  Array as Arr,
  Cache,
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
} from "effect";
import {
  type ItemMessage,
  matchedItems,
  type Shortlisted,
  shortlist,
} from "../domain/triggers/item-match";
import {
  aboutTopics,
  firedAt,
  matchLabel,
  type NearMiss,
  nearMisses,
  prefilter,
  promptTexts,
  readsPriority,
  type TriggerFacts,
  watchesItems,
} from "../domain/triggers/match";
import {
  ArrivalRecipients,
  ArrivalRecipientsLive,
} from "../repositories/assistant/arrival-recipients";
import {
  LabelStore,
  type LabelStored,
  type LabelStoreShape,
} from "../repositories/label-store";
import { ListItems, ListItemsLive } from "../repositories/list-items";
import {
  TriggerBacklogStore,
  type TriggerBacklogStoreShape,
} from "../repositories/trigger-backlog";
import { TriggerSkips, TriggerSkipsLive } from "../repositories/trigger-skips";
import { TriggerStore } from "../repositories/trigger-store";
import { AmbientState } from "./ambient-state";
import { entitledTriggerOwners } from "./trigger-entitlements";
import { TriggerMatches } from "./trigger-matches";

export interface Candidates {
  readonly prompts: readonly string[];
  readonly topics: readonly string[];
  readonly triggers: readonly Trigger[];
}

export interface LabelInput extends LabelStored {
  readonly candidates: Candidates;
  readonly facts: TriggerFacts;
  readonly label: Classification;
  readonly organizationId: string;
  readonly threadId: string | null;
}

export interface AmbientLabelsShape {
  readonly candidates: (
    organizationId: string,
    facts: TriggerFacts,
    ownerId?: string
  ) => Effect.Effect<Candidates>;
  readonly items: (
    organizationId: string,
    triggers: readonly Trigger[],
    message: ItemMessage
  ) => Effect.Effect<readonly Shortlisted[]>;
  readonly react: (input: LabelInput) => Effect.Effect<readonly Trigger[]>;
  readonly record: (input: LabelInput) => Effect.Effect<readonly Trigger[]>;
  readonly seen: LabelStoreShape["seen"];
  readonly stored: (
    organizationId: string,
    ref: MessageRef
  ) => Effect.Effect<Option.Option<Classification>>;
  readonly shadow: (
    member: Member
  ) => Effect.Effect<readonly ShadowRow[], HttpApiError.Forbidden>;
}

export class AmbientLabels extends Context.Tag("@avazal/ambient/AmbientLabels")<
  AmbientLabels,
  AmbientLabelsShape
>() {}

export const NO_CANDIDATES: Candidates = {
  prompts: [],
  topics: [],
  triggers: [],
};

const SHADOW_WINDOW = Duration.days(1);

const ITEM_READS = 4;

interface Scored {
  readonly score: FiredAt;
  readonly trigger: Trigger;
}

const firedOf = ({ label, threadId }: LabelInput) =>
  label.message.source === "chat"
    ? Option.some({
        conversationId: toConversationId(label.message.conversationId),
        messageId: toExternalId(label.message.id),
        ...(threadId === null ? {} : { threadId: toExternalId(threadId) }),
      })
    : Option.none();

const annotated = <A, E, R>(
  effect: Effect.Effect<A, E, R>,
  input: LabelInput
) =>
  effect.pipe(
    Effect.annotateLogs({
      organizationId: input.organizationId,
      messageId: input.label.message.id,
    })
  );

const announce = (
  input: LabelInput,
  matched: readonly Scored[],
  queued: TriggerBacklogStoreShape["queued"]
) => {
  const fired = firedOf(input);
  if (Option.isNone(fired) || matched.length === 0) {
    return Effect.void;
  }
  return Effect.flatMap(
    Effect.serviceOption(TriggerMatches),
    Option.match({
      onNone: () => Effect.void,
      onSome: ({ onMatch }) =>
        Effect.forEach(
          matched,
          ({ trigger, score }) =>
            onMatch({ trigger, ...fired.value, score }).pipe(
              Effect.zipRight(
                queued([
                  {
                    _tag: "FireTrigger",
                    triggerId: trigger.id,
                    fired: { _tag: "Matched", ...fired.value, score },
                  },
                ])
              )
            ),
          { discard: true }
        ),
    })
  );
};

export const AmbientLabelsLive = Layer.effect(
  AmbientLabels,
  Effect.gen(function* () {
    const labels = yield* LabelStore;
    const backlog = yield* TriggerBacklogStore;
    const triggers = yield* TriggerStore;
    const billing = yield* Billing;
    const recipients = yield* ArrivalRecipients;
    const skips = yield* TriggerSkips;
    const listItems = yield* ListItems;
    const enabled = yield* Cache.make({
      capacity: 1000,
      timeToLive: Duration.seconds(30),
      lookup: (organizationId: string) =>
        Effect.gen(function* () {
          const found = yield* triggers.enabledFor(organizationId, "message");
          const owners = yield* entitledTriggerOwners(
            billing,
            organizationId,
            found.map(({ ownerId }) => ownerId)
          );
          return found.filter(({ ownerId }) => owners.has(ownerId));
        }),
    });
    const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));

    const candidates = (
      organizationId: string,
      facts: TriggerFacts,
      ownerId?: string
    ) =>
      enabled.get(organizationId).pipe(
        Effect.map((found) => {
          const live = prefilter(
            ownerId === undefined
              ? found
              : found.filter(
                  (trigger) =>
                    trigger.scope === "personal" && trigger.ownerId === ownerId
                ),
            facts
          );
          return {
            triggers: live,
            topics: aboutTopics(live),
            prompts: promptTexts(live),
          };
        }),
        Effect.withSpan("AmbientLabels.candidates")
      );

    const priorities = Effect.fn("AmbientLabels.priorities")(function* (
      organizationId: string,
      message: MessageRef,
      candidates: readonly Trigger[]
    ) {
      const owners = Arr.dedupe(
        candidates.filter(readsPriority).map(({ ownerId }) => ownerId)
      );
      if (owners.length === 0 || message.source !== "chat") {
        return new Map<string, Priority>();
      }
      const state = yield* Effect.serviceOption(AmbientState);
      if (Option.isNone(state)) {
        yield* Effect.logWarning(
          "priority conditions unmatched: AmbientState is not provided"
        ).pipe(Effect.annotateLogs({ owners: owners.length }));
        return new Map<string, Priority>();
      }
      const viewers = yield* recipients.members(organizationId, owners);
      const verdicts = yield* Effect.forEach(
        viewers,
        ({ member }) =>
          Effect.map(state.value.messages(member, [message], "live"), (found) =>
            Option.map(
              Option.fromNullable(found[0]?.verdict),
              ({ priority }) => [member.userId, priority] as const
            )
          ),
        { concurrency: 10 }
      );
      return new Map(Arr.getSomes(verdicts));
    });

    const items = Effect.fn("AmbientLabels.items")(function* (
      organizationId: string,
      triggers: readonly Trigger[],
      message: ItemMessage
    ) {
      const lists = Arr.dedupe(
        triggers.filter(watchesItems).flatMap(({ when }) => itemListsOf(when))
      );
      const found = yield* Effect.forEach(
        lists,
        (list) => listItems.of(organizationId, list),
        { concurrency: ITEM_READS }
      );
      return shortlist(found.flat(), message);
    });

    const recordNearMisses = (input: LabelInput, misses: readonly NearMiss[]) =>
      Option.match(firedOf(input), {
        onNone: () => Effect.void,
        onSome: (fired) =>
          Effect.forEach(
            misses,
            ({ trigger, score, wouldFireAt }) =>
              skips.record(
                input.organizationId,
                trigger.id,
                "below_sensitivity",
                { _tag: "Matched", ...fired, score },
                wouldFireAt
              ),
            { discard: true }
          ),
      });

    const settle = Effect.fn("AmbientLabels.settle")(function* (
      input: LabelInput,
      at: Date
    ) {
      const { label, organizationId, threadId } = input;
      const priority = yield* priorities(
        organizationId,
        label.message,
        input.candidates.triggers
      );
      const priorityOf = (ownerId: string) => priority.get(ownerId);
      const verdicts = input.answers?.items ?? [];
      const itemOf = (trigger: Trigger) => matchedItems(trigger, verdicts);
      const matching = matchLabel(
        input.candidates.triggers,
        label,
        input.answers,
        input.facts,
        priorityOf,
        itemOf
      ).map((trigger) => ({
        trigger,
        score: firedAt(trigger, label, input.answers, itemOf),
      }));
      const recorded = yield* labels.match(
        organizationId,
        label.message,
        threadId,
        matching.map(({ trigger, score }) => ({
          triggerId: trigger.id,
          ...score,
        })),
        at
      );
      const matched = matching.filter(({ trigger }) =>
        recorded.includes(trigger.id)
      );
      yield* announce(input, matched, backlog.queued);
      yield* recordNearMisses(
        input,
        nearMisses(
          input.candidates.triggers,
          label,
          input.answers,
          input.facts,
          priorityOf,
          itemOf
        )
      );
      yield* Effect.logInfo("message matched").pipe(
        Effect.annotateLogs({
          type: label.type,
          source: label.source,
          matches: matched.length,
        })
      );
      return matched.map(({ trigger }) => trigger);
    });

    const record = Effect.fn("AmbientLabels.record")(function* (
      input: LabelInput
    ) {
      const at = yield* now;
      const { label, organizationId, threadId } = input;
      return (yield* labels.insert(organizationId, label, threadId, at, input))
        ? yield* settle(input, at)
        : [];
    });

    const react = Effect.fn("AmbientLabels.react")(function* (
      input: LabelInput
    ) {
      return yield* settle(input, yield* now);
    });

    const stored = (organizationId: string, ref: MessageRef) =>
      Effect.map(labels.of(organizationId, [ref]), Arr.head);

    const shadow = Effect.fn("AmbientLabels.shadow")(function* (
      member: Member
    ) {
      if (!permits(member.role, { agent: ["manage"] })) {
        return yield* new HttpApiError.Forbidden();
      }
      const since = new Date(
        (yield* Clock.currentTimeMillis) - Duration.toMillis(SHADOW_WINDOW)
      );
      const names = new Map(
        (yield* triggers.list(member)).map(({ id, name }) => [id, name])
      );
      const rows = yield* labels.since(member.organizationId, since);
      return rows.map(
        ({ matched, ...row }): ShadowRow => ({
          ...row,
          matches: matched.flatMap((id) => {
            const name = names.get(id);
            return name === undefined ? [] : [{ id, name }];
          }),
        })
      );
    });

    return AmbientLabels.of({
      candidates,
      items,
      seen: labels.seen,
      stored,
      record: (input) => annotated(record(input), input),
      react: (input) => annotated(react(input), input),
      shadow,
    });
  })
).pipe(Layer.provide([ArrivalRecipientsLive, ListItemsLive, TriggerSkipsLive]));
