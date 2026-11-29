import { HarnessKeys } from "@avazal/agents/repositories/harness-keys";
import { RunControl } from "@avazal/agents/services/run-control";
import { triggerRunId } from "@avazal/agents/services/run-ids";
import { ChatReads } from "@avazal/chat/repositories/chat-reads";
import { permits } from "@avazal/schema/access/org-permissions";
import {
  type PauseReason,
  pickOf,
  type Trigger,
} from "@avazal/schema/ambient/triggers/trigger";
import { Clock, Config, Effect, Layer, Option } from "effect";
import { dayWindow } from "../../domain/triggers/day-window";
import { keyProblem } from "../../domain/triggers/key-problem";
import { TriggerStore } from "../../repositories/trigger-store";
import { type TriggerMatch, TriggerMatches } from "../trigger-matches";
import { triggerDraft } from "./trigger-packet";

const TriggerDailyRuns = Config.integer("TRIGGER_DAILY_RUNS").pipe(
  Config.withDefault(20)
);

type Refusal =
  | "gone"
  | "off"
  | "no_owner"
  | "not_admin"
  | "unreadable"
  | "before_enabled";

const refuse = (reason: Refusal) =>
  Effect.logInfo("trigger match refused").pipe(Effect.annotateLogs({ reason }));

export const TriggerMatchesLive = Layer.effect(
  TriggerMatches,
  Effect.gen(function* () {
    const store = yield* TriggerStore;
    const keys = yield* HarnessKeys;
    const reads = yield* ChatReads;
    const control = yield* RunControl;
    const dailyRuns = yield* TriggerDailyRuns;

    const pause = (
      trigger: Trigger,
      organizationId: string,
      reason: PauseReason,
      until: Date | null
    ) =>
      store.pause(organizationId, trigger.id, reason, until).pipe(
        Effect.flatMap((paused) =>
          paused ? Effect.logInfo("trigger paused") : Effect.void
        ),
        Effect.annotateLogs({ reason })
      );

    const fire = Effect.fn("TriggerDispatch.fire")(function* (
      match: TriggerMatch
    ) {
      const found = yield* store.load(match.trigger.id);
      if (Option.isNone(found)) {
        return yield* refuse("gone");
      }
      const { trigger, owner, enabledAt, ownerTimeZone } = found.value;
      const agent = pickOf(trigger.agent);
      if (!trigger.enabled || trigger.paused !== null || agent === null) {
        return yield* refuse("off");
      }
      if (Option.isNone(owner)) {
        return yield* refuse("no_owner");
      }
      const member = owner.value;
      if (
        trigger.scope === "team" &&
        !permits(member.role, { agent: ["manage"] })
      ) {
        return yield* refuse("not_admin");
      }
      const page = yield* reads.replies(
        member,
        match.conversationId,
        match.threadId ?? match.messageId
      );
      const message = Option.flatMap(page, ({ root, replies }) =>
        Option.fromNullable(
          [root, ...replies].find(({ id }) => id === match.messageId)
        )
      );
      if (Option.isNone(page) || Option.isNone(message)) {
        return yield* refuse("unreadable");
      }
      if (enabledAt === null || message.value.sentAt < enabledAt) {
        return yield* refuse("before_enabled");
      }
      const problem = keyProblem(
        yield* keys.list(member),
        trigger.scope,
        agent
      );
      if (Option.isSome(problem)) {
        return yield* pause(trigger, member.organizationId, "key_broken", null);
      }
      const day = dayWindow(
        new Date(yield* Clock.currentTimeMillis),
        ownerTimeZone
      );
      const draft = triggerDraft(trigger, agent, page.value, message.value);
      yield* control
        .startForTrigger(member, draft, {
          runId: triggerRunId(
            member.organizationId,
            trigger.id,
            match.conversationId,
            message.value.thread?.rootId ?? message.value.id
          ),
          quota: { limit: dailyRuns, since: day.since, triggerId: trigger.id },
        })
        .pipe(
          Effect.tap((run) =>
            Effect.logInfo("trigger run started").pipe(
              Effect.annotateLogs({ runId: run.id })
            )
          ),
          Effect.catchTags({
            DailyRunLimit: () =>
              pause(trigger, member.organizationId, "daily_limit", day.until),
            CredentialNotFound: () =>
              pause(trigger, member.organizationId, "key_broken", null),
            AgentRejected: (error) =>
              error.reason === "unauthorized"
                ? pause(trigger, member.organizationId, "key_broken", null)
                : Effect.logWarning("trigger run was rejected").pipe(
                    Effect.annotateLogs({ reason: error.reason })
                  ),
          })
        );
    });

    return TriggerMatches.of({
      onMatch: (match) =>
        fire(match).pipe(
          Effect.annotateLogs({
            triggerId: match.trigger.id,
            conversationId: match.conversationId,
            messageId: match.messageId,
          })
        ),
    });
  })
);
