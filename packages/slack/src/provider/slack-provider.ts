import { createHash } from "node:crypto";
import { InvalidSignature, Rejected } from "@avazal/chat/domain/errors";
import type { ChatProviderShape } from "@avazal/chat/ports/chat-provider";
import type {
  DecodedDelivery,
  IngestRequest,
} from "@avazal/chat/ports/chat-provider-types";
import { isValidSignature } from "@avazal/crypto/webhooks/slack-v0";
import { ExternalId } from "@avazal/schema/chat/ids";
import { slackLinkOut } from "@avazal/schema/chat/slack/deep-link";
import { Transient } from "@avazal/schema/providers/errors";
import { HttpClient } from "@effect/platform";
import {
  Cache,
  Clock,
  Duration,
  Effect,
  Either,
  Exit,
  Option,
  Redacted,
  Ref,
  Schema,
} from "effect";
import { inspectBot } from "../auth/oauth-bot";
import { makeSession } from "../auth/slack-session";
import { SlackConfig } from "../config";
import { appEventsOf } from "../mapping/events/app-events";
import { eventChanges } from "../mapping/events/to-changes";
import { importedHistory } from "../mapping/history/imported-history";
import { connectionOf, teamIconUrl } from "../mapping/team";
import { AuthTest } from "../schemas/auth-test";
import { type EventCallback, SlackDelivery } from "../schemas/events/events";
import { Empty, TeamInfo } from "../schemas/responses";
import { readError, SLACK_PROVIDER_ID, SlackWire } from "../transport/wire";
import { newListSchemas } from "./reads/slack-list-reads";
import { makeTaskCommentContinuations } from "./reads/task-comment-continuations";
import { makeSlackConnect } from "./writes/slack-connect";

const decodeDelivery = Schema.decodeUnknownEither(
  Schema.parseJson(SlackDelivery)
);

const IDENTITY_TTL = Duration.minutes(5);
const IDENTITY_CAPACITY = 128;

const UNKNOWN_TEAM = ExternalId.make("unknown");

const bodyHash = (rawBody: string) =>
  createHash("sha256").update(rawBody).digest("hex");

const header = (request: IngestRequest, name: string) =>
  Object.entries(request.headers).find(
    ([key]) => key.toLowerCase() === name
  )?.[1];

const authorizedMembers = (delivery: EventCallback) =>
  delivery.authorizations
    .filter((authorization) => authorization.is_bot !== true)
    .map((authorization) => ExternalId.make(authorization.user_id));

interface ReadDelivery {
  readonly delivery: DecodedDelivery;
  readonly undecodable: Option.Option<string>;
}

const UNDECODABLE_DELIVERY = "delivery";

const readSlackDelivery = (rawBody: string): ReadDelivery => {
  const decoded = decodeDelivery(rawBody);
  if (Either.isLeft(decoded)) {
    return {
      delivery: {
        deliveryId: `undecodable:${bodyHash(rawBody)}`,
        workspaceExternalId: UNKNOWN_TEAM,
        appEvents: [],
        changes: [],
        followUps: [],
      },
      undecodable: Option.some(UNDECODABLE_DELIVERY),
    };
  }
  const delivery = decoded.right;
  switch (delivery.type) {
    case "url_verification":
      return {
        delivery: {
          deliveryId: `url_verification:${bodyHash(rawBody)}`,
          workspaceExternalId: UNKNOWN_TEAM,
          appEvents: [],
          challenge: delivery.challenge,
          changes: [],
          followUps: [],
        },
        undecodable: Option.none(),
      };
    case "app_rate_limited":
      return {
        delivery: {
          deliveryId: `app_rate_limited:${delivery.team_id}:${delivery.minute_rate_limited}`,
          workspaceExternalId: ExternalId.make(delivery.team_id),
          appEvents: [],
          changes: [],
          followUps: [{ _tag: "ReconcileAll" }],
        },
        undecodable: Option.none(),
      };
    default: {
      const teamId = ExternalId.make(delivery.team_id);
      const mapped = eventChanges(delivery.event, {
        teamId,
        authorizedMemberIds: authorizedMembers(delivery),
        eventTime: delivery.event_time,
      });
      return {
        delivery: {
          deliveryId: delivery.event_id,
          workspaceExternalId: teamId,
          appEvents: appEventsOf(delivery.event, teamId),
          changes: mapped.changes,
          followUps: mapped.followUps,
        },
        undecodable:
          mapped.undecodable === true
            ? Option.some(delivery.event.type)
            : Option.none(),
      };
    }
  }
};

export const decodeSlackDelivery = (rawBody: string) =>
  Effect.gen(function* () {
    const { delivery, undecodable } = readSlackDelivery(rawBody);
    if (Option.isSome(undecodable)) {
      yield* Effect.logWarning("slack delivery undecodable").pipe(
        Effect.annotateLogs({
          eventType: undecodable.value,
          deliveryId: delivery.deliveryId,
        })
      );
    }
    return delivery;
  });

export const makeSlackProvider = Effect.gen(function* () {
  const config = yield* SlackConfig;
  const wire = yield* SlackWire;
  const http = yield* HttpClient.HttpClient;
  const identities = yield* Cache.makeWith({
    capacity: IDENTITY_CAPACITY,
    lookup: (token: Redacted.Redacted) => {
      const caller = { token, teamId: null };
      return wire.callWithScopes === undefined
        ? wire.call("auth.test", {}, AuthTest, caller)
        : wire
            .callWithScopes("auth.test", {}, AuthTest, caller)
            .pipe(Effect.map(({ result, scopes }) => ({ ...result, scopes })));
    },
    timeToLive: (exit) => (Exit.isSuccess(exit) ? IDENTITY_TTL : Duration.zero),
  });
  const titles = yield* Ref.make<ReadonlyMap<string, string>>(new Map());
  const listSchemas = yield* Effect.sync(newListSchemas);
  const commentContinuations = yield* makeTaskCommentContinuations;
  const identify = (token: Redacted.Redacted) => identities.get(token);

  const verify = (request: IngestRequest) =>
    Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      const valid = Option.match(config.signingSecret, {
        onNone: () => false,
        onSome: (secret) =>
          isValidSignature(
            Redacted.value(secret),
            {
              rawBody: request.rawBody,
              signature: header(request, "x-slack-signature"),
              timestamp: header(request, "x-slack-request-timestamp"),
            },
            now
          ),
      });
      if (!valid) {
        return yield* new InvalidSignature();
      }
    });

  const provider: ChatProviderShape = {
    ...makeSlackConnect(wire),
    provider: SLACK_PROVIDER_ID,
    connectionOf,
    verify,
    decode: (request) => decodeSlackDelivery(request.rawBody),
    describeWorkspace: (token) =>
      Effect.gen(function* () {
        const who = yield* identify(token);
        const { team } = yield* wire.call("team.info", {}, TeamInfo, {
          token,
          teamId: who.team_id,
        });
        return {
          externalId: ExternalId.make(team.id),
          memberId: ExternalId.make(who.user_id),
          name: team.name,
          domain: team.domain ?? null,
          iconUrl: teamIconUrl(team.icon),
          ownAppId: Option.getOrNull(Option.map(config.appId, ExternalId.make)),
          scope: "",
        };
      }).pipe(
        Effect.mapError(readError),
        Effect.withSpan("SlackProvider.describeWorkspace")
      ),
    inspectBot: (token) =>
      inspectBot(config.apiUrl, Redacted.value(token)).pipe(
        Effect.map(({ botUserId, scopes }) => ({
          botUserId: ExternalId.make(botUserId),
          scopes,
        })),
        Effect.provideService(HttpClient.HttpClient, http),
        Effect.mapError((error) => new Transient({ reason: error.reason }))
      ),
    revoke: (token) =>
      wire.call("auth.revoke", {}, Empty, { token, teamId: null }).pipe(
        Effect.asVoid,
        Effect.catchTag("AuthRevoked", () => Effect.void),
        Effect.tap(() => identities.invalidate(token)),
        Effect.mapError(readError),
        Effect.withSpan("SlackProvider.revoke")
      ),
    session: (token, _self, plan) =>
      makeSession(
        {
          wire,
          http,
          identify,
          titles,
          listSchemas,
          commentContinuations,
          apiUrl: config.apiUrl,
          appListed: config.appListed,
        },
        token,
        plan
      ),
    historyThrottled: !config.appListed,
    importedHistory,
    tokenless: false,
    act: () =>
      Effect.fail(
        new Rejected({ reason: "Open this action in Slack to continue" })
      ).pipe(Effect.withSpan("SlackProvider.act")),
    linkOut: slackLinkOut,
  };
  return provider;
});
