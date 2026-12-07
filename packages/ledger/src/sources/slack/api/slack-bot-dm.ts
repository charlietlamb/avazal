import { Effect, Layer, Option, type Redacted } from "effect";
import { Directory } from "../../../api/directory";
import { LedgerDatabase } from "../../../db/ledger-database";
import { OrganizationId } from "../../../schema/ids";
import {
  DmFailed,
  refused,
  SlackDmSender,
} from "../../../triggers/slack-dm-sender";
import { readDmRoute } from "../store/connection-repository";
import { SlackConnections } from "../store/slack-connections";
import { isRevoked, SlackApi, type SlackFailure } from "./slack-api";
import { chatPostMessage, usersLookupByEmail } from "./slack-methods";

export const NO_SLACK = "no_slack_connection";
export const NO_BOT = "slack_bot_not_connected";
export const REINSTALL = "slack_reinstall_needed";

const TRANSIENT: ReadonlySet<string> = new Set([
  "ratelimited",
  "service_unavailable",
  "internal_error",
  "fatal_error",
]);
const MAYBE_SENT: ReadonlySet<string> = new Set([
  "internal_error",
  "fatal_error",
]);
const NEEDS_REINSTALL: ReadonlySet<string> = new Set([
  "missing_scope",
  "not_authed",
  "not_allowed_token_type",
]);

export const dmFailureOf = (failure: SlackFailure): DmFailed => {
  if (failure._tag === "SlackUnreachable") {
    return new DmFailed({
      reason: "slack_unreachable",
      retryable: true,
      maybeSent: true,
    });
  }
  if (isRevoked(failure) || NEEDS_REINSTALL.has(failure.code)) {
    return refused(REINSTALL);
  }
  return new DmFailed({
    reason: `slack:${failure.code}`,
    retryable: TRANSIENT.has(failure.code),
    maybeSent: MAYBE_SENT.has(failure.code),
  });
};

const storeDown = new DmFailed({
  reason: "store_unavailable",
  retryable: true,
  maybeSent: false,
});

const lookupFailureOf = (failure: SlackFailure) =>
  failure._tag === "SlackApiError" && failure.code === "users_not_found"
    ? refused(NO_SLACK)
    : dmFailureOf(failure);

export const SlackBotDmLive = Layer.effect(
  SlackDmSender,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const connections = yield* SlackConnections;
    const directory = yield* Directory;
    const api = yield* SlackApi;

    const emailOf = (orgId: string, personId: string) =>
      directory.members(OrganizationId.make(orgId)).pipe(
        Effect.mapError(() => storeDown),
        Effect.map(({ items }) =>
          Option.fromNullable(
            items.find((member) => member.personId === personId)?.email
          )
        )
      );

    const recipient = (
      orgId: string,
      personId: string,
      sourceId: string,
      token: Redacted.Redacted
    ) =>
      emailOf(orgId, personId).pipe(
        Effect.flatMap(
          Option.match({
            onNone: () => Effect.fail(refused(NO_SLACK)),
            onSome: (email) =>
              usersLookupByEmail(sourceId, token, email).pipe(
                Effect.mapError(lookupFailureOf)
              ),
          })
        )
      );

    return SlackDmSender.of({
      send: ({ orgId, personId, text }) =>
        Effect.gen(function* () {
          const route = yield* readDmRoute(db, orgId, personId).pipe(
            Effect.mapError(() => storeDown)
          );
          if (Option.isNone(route)) {
            return yield* refused(NO_BOT);
          }
          const sourceId = route.value.source_id;
          const bot = yield* connections
            .holder(orgId, sourceId, { bot: true })
            .pipe(Effect.mapError(() => storeDown));
          if (Option.isNone(bot)) {
            return yield* refused(NO_BOT);
          }
          const { token } = bot.value;
          const channel =
            route.value.slack_user_id ??
            (yield* recipient(orgId, personId, sourceId, token));
          return yield* chatPostMessage(sourceId, bot.value, {
            channel,
            text,
          }).pipe(
            Effect.mapError((failure) =>
              failure._tag === "PersonalWriteRefused"
                ? refused(NO_BOT)
                : dmFailureOf(failure)
            )
          );
        }).pipe(
          Effect.provideService(SlackApi, api),
          Effect.withSpan("SlackDmSender.send", { attributes: { orgId } })
        ),
    });
  })
);
