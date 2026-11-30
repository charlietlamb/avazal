import { Billing } from "@avazal/billing/ports/billing";
import { permits } from "@avazal/schema/access/org-permissions";
import type { ShadowRow } from "@avazal/schema/ambient/api";
import type {
  Classification,
  MessageRef,
  Priority,
} from "@avazal/schema/ambient/classification";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { toConversationId, toExternalId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import { HttpApiError } from "@effect/platform";
import {
  Array as Arr,
  Cache,
  Clock,
  Config,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
} from "effect";
import {
  aboutTopics,
  firedAt,
  matchLabel,
  prefilter,
  readsPriority,
  type TriggerFacts,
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
import {
  TriggerBacklogStore,
  type TriggerBacklogStoreShape,
} from "../repositories/trigger-backlog";
import { TriggerStore } from "../repositories/trigger-store";
import { AmbientState } from "./ambient-state";
import { TriggerMatches } from "./trigger-matches";

export interface Candidates {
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
  readonly record: (input: LabelInput) => Effect.Effect<readonly Trigger[]>;
  readonly seen: LabelStoreShape["seen"];
  readonly shadow: (
    member: Member
  ) => Effect.Effect<readonly ShadowRow[], HttpApiError.Forbidden>;
}

export class AmbientLabels extends Context.Tag("@avazal/ambient/AmbientLabels")<
  AmbientLabels,
  AmbientLabelsShape
>() {}

export const NO_CANDIDATES: Candidates = { topics: [], triggers: [] };

const AboutPerMessage = Config.integer("TRIGGER_ABOUT_PER_MESSAGE").pipe(
  Config.withDefault(3)
);

const SHADOW_WINDOW = Duration.days(1);

const announce = (
  input: LabelInput,
  matched: readonly Trigger[],
  queued: TriggerBacklogStoreShape["queued"]
) => {
  const { message } = input.label;
  if (message.source !== "chat" || matched.length === 0) {
    return Effect.void;
  }
  const fired = {
    conversationId: toConversationId(message.conversationId),
    messageId: toExternalId(message.id),
    ...(input.threadId === null
      ? {}
      : { threadId: toExternalId(input.threadId) }),
  };
  return Effect.flatMap(
    Effect.serviceOption(TriggerMatches),
    Option.match({
      onNone: () => Effect.void,
      onSome: ({ onMatch }) =>
        Effect.forEach(
          matched,
          (trigger) =>
            onMatch({ trigger, ...fired }).pipe(
              Effect.zipRight(
                queued([
                  {
                    _tag: "FireTrigger",
                    triggerId: trigger.id,
                    fired: { _tag: "Matched", ...fired },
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
    const aboutMax = yield* AboutPerMessage;
    const enabled = yield* Cache.make({
      capacity: 1000,
      timeToLive: Duration.seconds(30),
      lookup: (organizationId: string) =>
        Effect.flatMap(
          billing.entitled({ id: organizationId }, "triggers"),
          (entitled) =>
            entitled
              ? triggers.enabledFor(organizationId, "message")
              : Effect.succeed([])
        ),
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
          return { triggers: live, topics: aboutTopics(live, aboutMax) };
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

    const record = Effect.fn("AmbientLabels.record")(function* (
      input: LabelInput
    ) {
      const at = yield* now;
      const { label, organizationId, threadId } = input;
      if (!(yield* labels.insert(organizationId, label, threadId, at, input))) {
        return [];
      }
      const priority = yield* priorities(
        organizationId,
        label.message,
        input.candidates.triggers
      );
      const matching = matchLabel(
        input.candidates.triggers,
        label,
        input.answers,
        input.facts,
        (ownerId) => priority.get(ownerId)
      );
      const recorded = yield* labels.match(
        organizationId,
        label.message,
        threadId,
        matching.map((trigger) => ({
          triggerId: trigger.id,
          ...firedAt(trigger, label, input.answers),
        })),
        at
      );
      const matched = matching.filter(({ id }) => recorded.includes(id));
      yield* announce(input, matched, backlog.queued);
      yield* Effect.logInfo("message labelled").pipe(
        Effect.annotateLogs({
          type: label.type,
          source: label.source,
          matches: matched.length,
        })
      );
      return matched;
    });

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
      seen: labels.seen,
      record: (input) =>
        record(input).pipe(
          Effect.annotateLogs({
            organizationId: input.organizationId,
            messageId: input.label.message.id,
          })
        ),
      shadow,
    });
  })
).pipe(Layer.provide(ArrivalRecipientsLive));
