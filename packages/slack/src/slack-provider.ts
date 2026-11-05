import { createHash } from "node:crypto";
import type {
  ChatProviderShape,
  DecodedDelivery,
  IngestRequest,
} from "@avazal/chat/chat-provider";
import { InvalidSignature, Rejected } from "@avazal/chat/errors";
import { ExternalId } from "@avazal/schema/chat-ids";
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
import { SlackConfig } from "./config";
import { teamIconUrl } from "./mapping/team";
import { eventChanges } from "./mapping/to-changes";
import { AuthTest } from "./schemas/auth-test";
import { type EventCallback, SlackDelivery } from "./schemas/events";
import { Empty, TeamInfo } from "./schemas/responses";
import { isValidSignature } from "./signature";
import { makeSlackConnect } from "./slack-connect";
import { makeSession } from "./slack-session";
import { readError, SLACK_PROVIDER_ID, SlackWire } from "./wire";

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
      });
      return {
        delivery: {
          deliveryId: delivery.event_id,
          workspaceExternalId: teamId,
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
    lookup: (token: Redacted.Redacted) =>
      wire.call("auth.test", {}, AuthTest, { token, teamId: null }),
    timeToLive: (exit) => (Exit.isSuccess(exit) ? IDENTITY_TTL : Duration.zero),
  });
  const titles = yield* Ref.make<ReadonlyMap<string, string>>(new Map());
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
    connectionOf: (authAccountId) => {
      const [team, user, ...rest] = authAccountId.split(":");
      return team && user && rest.length === 0
        ? Option.some({
            workspaceExternalId: ExternalId.make(team),
            memberId: ExternalId.make(user),
          })
        : Option.none();
    },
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
    revoke: (token) =>
      wire.call("auth.revoke", {}, Empty, { token, teamId: null }).pipe(
        Effect.asVoid,
        Effect.catchTag("AuthRevoked", () => Effect.void),
        Effect.tap(() => identities.invalidate(token)),
        Effect.mapError(readError),
        Effect.withSpan("SlackProvider.revoke")
      ),
    session: (token) =>
      makeSession(
        {
          wire,
          http,
          identify,
          titles,
          apiUrl: config.apiUrl,
          appListed: config.appListed,
        },
        token
      ),
    historyThrottled: !config.appListed,
    tokenless: false,
    act: () =>
      Effect.fail(
        new Rejected({ reason: "Open this action in Slack to continue" })
      ).pipe(Effect.withSpan("SlackProvider.act")),
    linkOut: (target) => {
      if (target.huddle === true && target.conversationId !== undefined) {
        const huddle = new URLSearchParams({
          team: target.workspaceExternalId,
          id: target.conversationId,
        });
        return {
          appUrl: `slack://huddle?${huddle.toString()}`,
          webUrl: `https://app.slack.com/huddle/${target.workspaceExternalId}/${target.conversationId}`,
        };
      }
      const query = new URLSearchParams({
        team: target.workspaceExternalId,
        ...(target.conversationId ? { id: target.conversationId } : {}),
        ...(target.messageId ? { message: target.messageId } : {}),
      });
      return {
        appUrl: `slack://${target.conversationId ? "channel" : "open"}?${query.toString()}`,
        webUrl: [
          "https://app.slack.com/client",
          target.workspaceExternalId,
          target.conversationId,
        ]
          .filter((part) => part !== undefined)
          .join("/"),
      };
    },
  };
  return provider;
});
