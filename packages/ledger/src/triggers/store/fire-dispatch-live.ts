import { Listener } from "@avazal/db-client/listener";
import { JevMeter } from "@avazal/jev/jev-meter";
import { Duration, Effect, Layer, Option } from "effect";
import { AgentTurn } from "../../agent/agent-turn";
import { holdLease, now } from "../../db/lease-clock";
import { LedgerDatabase } from "../../db/ledger-database";
import { IntakeLimits } from "../../intake/intake-limits";
import { GmailFeed } from "../../sources/gmail/gmail-feed";
import { storeCall } from "../../store/store-call";
import { makeStoreMethods } from "../../store/store-methods";
import { followChannel } from "../../store/tail-follower";
import { unsupported } from "../catalogue";
import { deliver, notSent, type Settlement } from "../delivery";
import { destinationsOf, EVALUATE_DESTINATION, ME } from "../destinations";
import { FireDispatch } from "../fire-dispatch";
import { type FireDraft, fireDrafts } from "../fire-message";
import { SemanticTrigger } from "../semantic-trigger";
import { type Owner, SlackSender } from "../slack-sender";
import { slackSourceUrl } from "../slack-source-url";
import { EventTriggersEnabled, TriggerConfig } from "../trigger-config";
import {
  PROBLEM_INSTRUCTION,
  PROBLEM_REASON,
  problemDraft,
} from "../trigger-problem";
import { type TriggerTurn, writeTrigger } from "../trigger-turn";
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

    const compose = (
      fire: ClaimedFire,
      address: string,
      instruction: string,
      link: TriggerTurn["link"],
      { event, fallback }: FireDraft
    ) =>
      event === undefined
        ? Effect.succeed(fallback)
        : Effect.map(
            writeTrigger(agent, meter, {
              address,
              event,
              instruction,
              link,
              orgId: fire.orgId,
            }),
            Option.getOrElse(() => fallback)
          );

    const sendMatched = (
      fire: ClaimedFire,
      token: string,
      trigger: StoredTrigger,
      matched: NonNullable<Effect.Effect.Success<ReturnType<typeof fireMatch>>>
    ) =>
      Effect.gen(function* () {
        const { facts, tickets, workId } = matched;
        const owner = { orgId: fire.orgId, ownerId: trigger.ownerId };
        const link =
          facts.slack === undefined
            ? {
                url: new URL(`/chains/${workId}`, site).href,
                label: "Open the chain",
              }
            : yield* slackLink(sender, owner, facts.url, facts.slack.channelId);
        const drafts = fireDrafts({
          cause: fire.cause,
          facts,
          link,
          note: trigger.draft.prompt,
          refs: trigger.draft.refs,
          tickets,
          toOwner: fire.destination === ME,
        });
        const write = (draft: FireDraft) =>
          compose(fire, fire.id, trigger.draft.prompt, link, draft);
        const text = yield* write(drafts.text);
        const preview =
          drafts.preview === undefined
            ? undefined
            : {
                eventId: fire.eventId,
                sourceId: drafts.preview.sourceId,
                text: yield* write(drafts.preview),
              };
        const held = yield* storeCall(() =>
          markSending(db, fire, token, trigger)
        );
        if (!held) {
          return;
        }
        const settlement = yield* deliver(
          sender.send({
            ...owner,
            destination: fire.destination,
            reason: "trigger",
            refs: [trigger.id, fire.id],
            text,
            unfurl: facts.slack !== undefined,
            ...(preview === undefined ? {} : { slackPreview: preview }),
          }),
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
      if (outcome !== "not_sent" || retryable) {
        return Effect.void;
      }
      return Effect.gen(function* () {
        if (!(yield* markBroken(db, fire, reason))) {
          return;
        }
        const { link, ...draft } = problemDraft({
          destination: fire.destination,
          name: trigger.draft.name,
          note: trigger.draft.prompt,
          reason,
          refs: trigger.draft.refs,
          url: new URL(`/triggers/${trigger.id}`, site).href,
        });
        const text = yield* compose(
          fire,
          `${fire.id}:${PROBLEM_REASON}`,
          PROBLEM_INSTRUCTION,
          link,
          draft
        );
        const told = yield* deliver(
          sender.send({
            orgId: fire.orgId,
            ownerId: trigger.ownerId,
            destination: ME,
            reason: PROBLEM_REASON,
            refs: [trigger.id, fire.id],
            text,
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

const slackLink = (
  sender: typeof SlackSender.Service,
  owner: Owner,
  raw: string | undefined,
  channelId: string
) => {
  const url = slackSourceUrl(raw, channelId);
  if (url === undefined) {
    return Effect.succeed(undefined);
  }
  const messageTs = new URL(url).searchParams.get("message_ts") ?? "";
  return Effect.map(
    sender.permalink(owner, channelId, messageTs),
    (permalink) => ({
      url: Option.getOrElse(permalink, () => url),
      label: "Open in Slack",
    })
  );
};
