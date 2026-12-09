import { Listener } from "@avazal/db-client/listener";
import { JevMeter } from "@avazal/jev/jev-meter";
import { Array as Arr, Duration, Effect, Layer, Option } from "effect";
import {
  type AgentMessage,
  type Composed,
  composeMessage,
  writeMessage,
} from "../../agent/agent-message";
import { AgentTurn } from "../../agent/agent-turn";
import { holdLease, now } from "../../db/lease-clock";
import { LedgerDatabase } from "../../db/ledger-database";
import { IntakeLimits } from "../../intake/intake-limits";
import { GMAIL_RESULT } from "../../schema/trigger";
import { GmailFeed } from "../../sources/gmail/gmail-feed";
import { readAsker } from "../../sources/slack/store/connection-repository";
import { storeCall } from "../../store/store-call";
import { makeStoreMethods } from "../../store/store-methods";
import { followChannel } from "../../store/tail-follower";
import { unsupported } from "../catalogue";
import { deliver, held, notSent, type Settlement } from "../delivery";
import {
  destinationsOf,
  EVALUATE_DESTINATION,
  ME,
  mentionedChannels,
} from "../destinations";
import { FireDispatch } from "../fire-dispatch";
import { fireMessage } from "../fire-message";
import { resolvePostIn } from "../post-in";
import { SemanticTrigger } from "../semantic-trigger";
import { slackPermalink } from "../slack-permalink";
import {
  type Owner,
  SendFailed,
  SlackSender,
  SOURCE_PRIVATE,
} from "../slack-sender";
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
  routeFire,
  settleFire,
} from "./fires-repository";
import {
  gmailAuthorization,
  isGmailFire,
  settleGmailFire,
} from "./gmail-settlement";
import { endEvaluation, evaluateFire } from "./semantic-dispatch";
import { type StoredTrigger, triggerById } from "./trigger-repository";

const CLAIM_BATCH = 25;
const SEND_CONCURRENCY = 4;
const FIRE_LEASE = Duration.minutes(5);
const NO_LONGER_MATCHES = new SendFailed({
  reason: "no_longer_matches",
  retryable: false,
  maybeSent: false,
});
const SOURCE_HIDDEN = new SendFailed({
  reason: "slack_source_hidden",
  retryable: false,
  maybeSent: false,
});

type Matched = NonNullable<Effect.Effect.Success<ReturnType<typeof fireMatch>>>;
type SendContext = { readonly matched: Matched } | { readonly gmail: true };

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

const repostsPrivate = (fire: ClaimedFire, { facts }: Matched) =>
  fire.destination !== ME && facts.slack?.restricted === true;

const dispatchProblem = (
  fire: ClaimedFire,
  trigger: StoredTrigger,
  evaluation: boolean
) => {
  if (!currentRule(fire, trigger)) {
    return "rule_changed";
  }
  if (
    !(
      evaluation ||
      destinationsOf(trigger.draft).includes(fire.destination) ||
      trigger.postIn?.some(({ id }) => id === fire.destination)
    )
  ) {
    return "destination_removed";
  }
  return hasEvent(fire) ? undefined : "event_gone";
};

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

    const settle = (fire: ClaimedFire, token: string, settlement: Settlement) =>
      Effect.flatMap(now, (at) =>
        storeCall(() => settleFire(db, fire, token, settlement, at))
      );

    const notificationOf = (
      fire: ClaimedFire,
      owner: Owner,
      trigger: StoredTrigger,
      context: SendContext
    ) =>
      Effect.gen(function* () {
        if ("gmail" in context) {
          return {
            message: { event: { event: GMAIL_RESULT, to: "owner" }, links: [] },
            stillVisible: Effect.succeed(false),
            visible: false,
            unfurl: false,
          };
        }
        const { matched } = context;
        const { facts, tickets } = matched;
        const toOwner = fire.destination === ME;
        const sourceId = facts.slack?.sourceId;
        const stillVisible =
          toOwner && sourceId !== undefined
            ? sender.visible(owner, { eventId: fire.eventId, sourceId })
            : Effect.succeed(false);
        const visible = yield* stillVisible;
        return {
          message: fireMessage({
            cause: fire.cause,
            channels: mentionedChannels(trigger.draft),
            facts,
            link: yield* sourceLink(owner, matched),
            tickets,
            toOwner,
            visible: visible || !toOwner,
          }),
          stillVisible,
          visible,
          unfurl: facts.slack !== undefined,
        };
      });

    const sendAuthorizedGmail = (
      fire: ClaimedFire,
      token: string,
      trigger: StoredTrigger,
      send: ReturnType<typeof sender.send>
    ) =>
      Effect.gen(function* () {
        const authorize = yield* gmailAuthorization(gmail, fire, trigger);
        if (
          authorize === undefined ||
          !(yield* storeCall(() =>
            markSending(db, fire, token, trigger, authorize)
          ))
        ) {
          return yield* NO_LONGER_MATCHES;
        }
        return yield* send;
      }).pipe(
        Effect.catchTag("StoreUnavailable", () =>
          Effect.fail(NO_LONGER_MATCHES)
        )
      );

    const guardSource = (
      send: ReturnType<typeof sender.send>,
      visible: boolean,
      stillVisible: ReturnType<typeof sender.visible>
    ) =>
      visible
        ? Effect.flatMap(stillVisible, (still) =>
            still ? send : Effect.fail(SOURCE_HIDDEN)
          )
        : send;

    const sendNotification = (
      fire: ClaimedFire,
      token: string,
      trigger: StoredTrigger,
      context: SendContext
    ) =>
      Effect.gen(function* () {
        const isGmail = "gmail" in context;
        if (!isGmail && fire.destination === ME) {
          const channels = (yield* postInOf(fire, trigger)).map(({ id }) => id);
          if (Arr.isNonEmptyReadonlyArray(channels)) {
            return yield* Effect.asVoid(
              storeCall(() => routeFire(db, fire, token, channels))
            );
          }
        }
        const owner = { orgId: fire.orgId, ownerId: trigger.ownerId };
        const { message, stillVisible, visible, unfurl } =
          yield* notificationOf(fire, owner, trigger, context);
        const composed = yield* composeFor(fire, trigger, !isGmail, message);
        if (composed._tag !== "Written") {
          return yield* unwritten(fire, token, composed);
        }
        if (
          !(
            isGmail ||
            (yield* storeCall(() => markSending(db, fire, token, trigger)))
          )
        ) {
          return;
        }
        const send = sender.send({
          ...owner,
          destination: fire.destination,
          reason: "trigger",
          refs: [trigger.id, fire.id],
          text: composed.text,
          unfurl,
        });
        const guarded = isGmail
          ? sendAuthorizedGmail(fire, token, trigger, send)
          : guardSource(send, visible, stillVisible);
        const settlement = yield* deliver(guarded, retries, backoff);
        yield* settle(fire, token, settlement);
        yield* reportProblem(fire, trigger, settlement);
      });

    const refuse = (
      fire: ClaimedFire,
      token: string,
      trigger: StoredTrigger,
      settlement: Settlement
    ) =>
      Effect.zipRight(
        settle(fire, token, settlement),
        reportProblem(fire, trigger, settlement)
      );

    const unwritten = (fire: ClaimedFire, token: string, composed: Composed) =>
      composed._tag === "Held"
        ? settle(fire, token, held(composed.reason))
        : Effect.void;

    const postInOf = (fire: ClaimedFire, trigger: StoredTrigger) =>
      trigger.postIn === undefined
        ? resolvePostIn(
            { agent, db, meter, sender },
            {
              draft: trigger.draft,
              id: trigger.id,
              orgId: fire.orgId,
              ownerId: trigger.ownerId,
            }
          )
        : Effect.succeed(trigger.postIn);

    const composeFor = (
      fire: ClaimedFire,
      trigger: StoredTrigger,
      asOwner: boolean,
      message: Effect.Effect.Success<
        ReturnType<typeof notificationOf>
      >["message"]
    ) =>
      Effect.gen(function* () {
        const asker = asOwner
          ? yield* readAsker(db, fire.orgId, trigger.ownerId)
          : Option.none();
        return yield* composeMessage(agent, meter, {
          address:
            fire.destination === ME
              ? fire.id
              : `${fire.id}:${fire.destination}`,
          orgId: fire.orgId,
          instruction: trigger.draft.prompt,
          ...Option.match(asker, {
            onNone: () => ({}),
            onSome: (found) => ({ asker: found }),
          }),
          ...message,
        });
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
        reason === SOURCE_HIDDEN.reason ||
        reason === NO_LONGER_MATCHES.reason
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

    const sendGmail = (
      fire: ClaimedFire,
      token: string,
      trigger: StoredTrigger
    ) =>
      Effect.gen(function* () {
        const authorize = eventTriggers
          ? yield* gmailAuthorization(gmail, fire, trigger)
          : undefined;
        if (
          authorize === undefined ||
          !(yield* storeCall(() => db.transaction(authorize)))
        ) {
          return yield* settle(fire, token, notSent("no_longer_matches"));
        }
        yield* sendNotification(fire, token, trigger, { gmail: true });
      });

    const handle = (fire: ClaimedFire, token: string) => {
      const evaluation = fire.destination === EVALUATE_DESTINATION;
      const gmailFire = isGmailFire(fire);
      const skip = (reason: string) =>
        evaluation
          ? endEvaluation(db, fire, token, reason)
          : settle(fire, token, notSent(reason));

      const dispatch = Effect.gen(function* () {
        const found = yield* triggerById(db, fire.orgId, fire.triggerId);
        if (Option.isNone(found) || !found.value.enabled) {
          return yield* skip("trigger_off");
        }
        const trigger = found.value;
        const problem = dispatchProblem(fire, trigger, evaluation);
        if (problem !== undefined) {
          return yield* skip(problem);
        }
        if (gmailFire) {
          return yield* sendGmail(fire, token, trigger);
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
        yield* repostsPrivate(fire, matched)
          ? refuse(fire, token, trigger, notSent(SOURCE_PRIVATE))
          : sendNotification(fire, token, trigger, { matched });
      });
      return (
        gmailFire && fire.destination !== ME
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
