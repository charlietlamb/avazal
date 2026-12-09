import { Listener } from "@avazal/db-client/listener";
import { JevMeter } from "@avazal/jev/jev-meter";
import { Duration, Effect, Layer, Option } from "effect";
import {
  type AgentMessage,
  composeMessage,
  writeMessage,
} from "../../agent/agent-message";
import { AgentTurn } from "../../agent/agent-turn";
import { holdLease, now } from "../../db/lease-clock";
import { LedgerDatabase } from "../../db/ledger-database";
import { IntakeLimits } from "../../intake/intake-limits";
import { GmailFeed } from "../../sources/gmail/gmail-feed";
import { readAsker } from "../../sources/slack/store/connection-repository";
import { storeCall } from "../../store/store-call";
import { makeStoreMethods } from "../../store/store-methods";
import { followChannel } from "../../store/tail-follower";
import { unsupported } from "../catalogue";
import { deliver, heldReason, notSent, type Settlement } from "../delivery";
import { destinationsOf, EVALUATE_DESTINATION, ME } from "../destinations";
import { FireDispatch } from "../fire-dispatch";
import { fireMessage } from "../fire-message";
import { SemanticTrigger } from "../semantic-trigger";
import { slackPermalink } from "../slack-permalink";
import { type Owner, SendFailed, SlackSender } from "../slack-sender";
import { EventTriggersEnabled, TriggerConfig } from "../trigger-config";
import {
  PROBLEM_INSTRUCTION,
  PROBLEM_REASON,
  problemMessage,
} from "../trigger-problem";
import { clearBroken, markBroken } from "./broken-repository";
import { fireMatch } from "./fire-match";
import {
  type ClaimedFire,
  claimFires,
  FIRES_CHANNEL,
  markSending,
  settleFire,
} from "./fires-repository";
import { isGmailFire, settleGmailFire } from "./gmail-settlement";
import { endEvaluation, evaluateFire } from "./semantic-dispatch";
import { type StoredTrigger, triggerById } from "./trigger-repository";

const CLAIM_BATCH = 25;
const SEND_CONCURRENCY = 4;
const FIRE_LEASE = Duration.minutes(5);
const SOURCE_HIDDEN = new SendFailed({
  reason: "slack_source_hidden",
  retryable: false,
  maybeSent: false,
});

type Matched = NonNullable<Effect.Effect.Success<ReturnType<typeof fireMatch>>>;

const hasEvent = ({ seq, type }: ClaimedFire) =>
  seq !== undefined && type !== undefined;

const currentRule = (fire: ClaimedFire, trigger: StoredTrigger) =>
  fire.perEvent
    ? fire.revision === trigger.revision &&
      fire.armedAt !== undefined &&
      fire.armedAt.getTime() === trigger.enabledAt?.getTime()
    : trigger.draft.condition === undefined &&
      trigger.draft.when.sources.every(
        (source) => unsupported(source).length === 0
      );

export const FireDispatchLive = Layer.effect(
  FireDispatch,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const listener = yield* Listener;
    const sender = yield* SlackSender;
    const judge = yield* SemanticTrigger;
    const agent = yield* AgentTurn;
    const gmail = yield* GmailFeed;
    const meter = yield* JevMeter;
    const eventTriggers = yield* EventTriggersEnabled;
    const { services } = yield* makeStoreMethods("FireDispatch");
    const { maxAttempts } = yield* IntakeLimits;
    const { retries, backoff, site } = yield* TriggerConfig;

    const write = (fire: ClaimedFire, message: Omit<AgentMessage, "orgId">) =>
      writeMessage(agent, meter, { ...message, orgId: fire.orgId });

    const sourceLink = (owner: Owner, { facts, workId }: Matched) =>
      facts.slack === undefined
        ? Effect.succeed({
            url: new URL(`/chains/${workId}`, site).href,
            label: "Open the chain",
          })
        : Effect.map(
            slackPermalink(sender, owner, facts.url, facts.slack.channelId),
            (permalink) =>
              Option.getOrUndefined(
                Option.map(permalink, (url) => ({
                  url,
                  label: "Open in Slack",
                }))
              )
          );

    const sendMatched = (
      fire: ClaimedFire,
      token: string,
      trigger: StoredTrigger,
      matched: Matched
    ) =>
      Effect.gen(function* () {
        const { facts, tickets } = matched;
        const owner = { orgId: fire.orgId, ownerId: trigger.ownerId };
        const toOwner = fire.destination === ME;
        const sourceId = facts.slack?.sourceId;
        const stillVisible =
          toOwner && sourceId !== undefined
            ? sender.visible(owner, { eventId: fire.eventId, sourceId })
            : Effect.succeed(false);
        const visible = yield* stillVisible;
        const asker = toOwner
          ? yield* readAsker(db, fire.orgId, trigger.ownerId)
          : Option.none();
        const composed = yield* composeMessage(agent, meter, {
          address: fire.id,
          orgId: fire.orgId,
          instruction: trigger.draft.prompt,
          ...Option.match(asker, {
            onNone: () => ({}),
            onSome: (found) => ({ asker: found }),
          }),
          ...fireMessage({
            cause: fire.cause,
            facts,
            link: yield* sourceLink(owner, matched),
            tickets,
            toOwner,
            visible,
          }),
        });
        if (composed._tag === "Unwritten") {
          return;
        }
        if (composed._tag === "Held") {
          const at = yield* now;
          return yield* storeCall(() =>
            settleFire(
              db,
              fire,
              token,
              notSent(heldReason(composed.reason)),
              at
            )
          );
        }
        const sending = yield* storeCall(() =>
          markSending(db, fire, token, trigger)
        );
        if (!sending) {
          return;
        }
        const send = sender.send({
          ...owner,
          destination: fire.destination,
          reason: "trigger",
          refs: [trigger.id, fire.id],
          text: composed.text,
          unfurl: facts.slack !== undefined,
        });
        const settlement = yield* deliver(
          visible
            ? Effect.flatMap(stillVisible, (still) =>
                still ? send : Effect.fail(SOURCE_HIDDEN)
              )
            : send,
          retries,
          backoff
        );
        const at = yield* now;
        yield* storeCall(() => settleFire(db, fire, token, settlement, at));
        yield* reportProblem(fire, trigger, settlement);
      });

    const reportProblem = (
      fire: ClaimedFire,
      trigger: StoredTrigger,
      { outcome, reason = "", retryable }: Settlement
    ) => {
      if (outcome === "sent") {
        return clearBroken(db, fire);
      }
      if (
        outcome !== "not_sent" ||
        retryable ||
        reason === SOURCE_HIDDEN.reason
      ) {
        return Effect.void;
      }
      return Effect.gen(function* () {
        if (!(yield* markBroken(db, fire, reason))) {
          return;
        }
        const text = yield* write(fire, {
          address: `${fire.id}:${PROBLEM_REASON}`,
          instruction: PROBLEM_INSTRUCTION,
          ...problemMessage({
            destination: fire.destination,
            name: trigger.draft.name,
            note: trigger.draft.prompt,
            reason,
            refs: trigger.draft.refs,
            url: new URL(`/triggers/${trigger.id}`, site).href,
          }),
        });
        if (Option.isNone(text)) {
          return yield* Effect.asVoid(clearBroken(db, fire));
        }
        const told = yield* deliver(
          sender.send({
            orgId: fire.orgId,
            ownerId: trigger.ownerId,
            destination: ME,
            reason: PROBLEM_REASON,
            refs: [trigger.id, fire.id],
            text: text.value,
          }),
          retries,
          backoff
        );
        if (told.outcome !== "sent") {
          yield* Effect.logWarning("trigger problem notice not delivered", {
            triggerId: trigger.id,
            reason: told.reason,
          });
        }
      });
    };

    const handle = (fire: ClaimedFire, token: string) => {
      const evaluation = fire.destination === EVALUATE_DESTINATION;
      const skip = (reason: string) =>
        evaluation
          ? endEvaluation(db, fire, token, reason)
          : Effect.flatMap(now, (at) =>
              storeCall(() => settleFire(db, fire, token, notSent(reason), at))
            );

      const dispatch = Effect.gen(function* () {
        const found = yield* triggerById(db, fire.orgId, fire.triggerId);
        if (Option.isNone(found) || !found.value.enabled) {
          return yield* skip("trigger_off");
        }
        const trigger = found.value;
        if (!currentRule(fire, trigger)) {
          return yield* skip("rule_changed");
        }
        if (
          !(
            evaluation ||
            destinationsOf(trigger.draft).includes(fire.destination)
          )
        ) {
          return yield* skip("destination_removed");
        }
        if (!hasEvent(fire)) {
          return yield* skip("event_gone");
        }
        const matched = yield* fireMatch(db, fire, trigger);
        if (matched === undefined) {
          return yield* skip("no_longer_matches");
        }
        if (evaluation) {
          return yield* evaluateFire(
            judge,
            db,
            fire,
            token,
            maxAttempts,
            trigger,
            matched.facts
          );
        }
        yield* sendMatched(fire, token, trigger, matched);
      });
      return (
        isGmailFire(fire)
          ? settleGmailFire(db, gmail, fire, token, eventTriggers)
          : dispatch
      ).pipe(
        Effect.provide(services),
        Effect.catchAll((error) => Effect.logWarning("fire failed", error)),
        Effect.catchAllDefect((defect) =>
          Effect.logWarning("fire failed", defect)
        ),
        Effect.annotateLogs({ orgId: fire.orgId, fireId: fire.id }),
        Effect.withSpan("FireDispatch.handle")
      );
    };

    const drain = (lane: Parameters<typeof claimFires>[3]) =>
      Effect.gen(function* () {
        const held = yield* holdLease(FIRE_LEASE, maxAttempts);
        const fires = yield* storeCall(() =>
          claimFires(db, CLAIM_BATCH, held, lane, judge.available)
        );
        yield* Effect.forEach(fires, (fire) => handle(fire, held.token), {
          concurrency: SEND_CONCURRENCY,
          discard: true,
        });
        return fires.length;
      }).pipe(Effect.withSpan("FireDispatch.claim"));

    const lanes = eventTriggers
      ? [
          drain("legacy"),
          drain("event"),
          drain("slackOwner"),
          ...(judge.available ? [drain("evaluation")] : []),
        ]
      : [drain("legacy")];
    const runOnce = Effect.map(
      Effect.all(lanes, { concurrency: "unbounded" }),
      (counts) => counts.reduce((sum, count) => sum + count, 0)
    );
    const run = Effect.all(
      lanes.map((lane) =>
        followChannel(
          listener,
          FIRES_CHANNEL,
          lane.pipe(
            Effect.repeat({ while: (claimed) => claimed === CLAIM_BATCH })
          ),
          "fire dispatch pass failed"
        )
      ),
      { concurrency: "unbounded", discard: true }
    ).pipe(
      Effect.flatMap(() => Effect.never),
      Effect.withSpan("FireDispatch.run")
    );

    return FireDispatch.of({ runOnce, run });
  })
);
