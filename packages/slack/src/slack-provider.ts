import { createHash } from "node:crypto";
import type {
  ChatProviderShape,
  DecodedDelivery,
  IngestRequest,
} from "@avazal/chat/chat-provider";
import { InvalidSignature, Rejected } from "@avazal/chat/errors";
import { ExternalId } from "@avazal/schema/chat-ids";
import { serverClock } from "@avazal/schema/format-date";
import { HttpClient } from "@effect/platform";
import { Clock, Effect, Either, Option, Redacted, Ref, Schema } from "effect";
import { SlackConfig } from "./config";
import { resolveAppAction } from "./mapping/app-actions";
import { messageChanges } from "./mapping/from-history";
import { eventChanges } from "./mapping/to-changes";
import { type EventCallback, SlackDelivery } from "./schemas/events";
import { SlackMessage } from "./schemas/message";
import { AuthTest, Empty, TeamInfo, UpdatedMessage } from "./schemas/responses";
import { isValidSignature } from "./signature";
import { makeSession } from "./slack-session";
import { mapWriteError } from "./slack-writes";
import { readError, SLACK_PROVIDER_ID, SlackWire } from "./wire";

const decodeMessage = Schema.decodeUnknownSync(SlackMessage);

const decodeDelivery = Schema.decodeUnknownEither(
  Schema.parseJson(SlackDelivery)
);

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

export const decodeSlackDelivery = (rawBody: string): DecodedDelivery => {
  const decoded = decodeDelivery(rawBody);
  if (Either.isLeft(decoded)) {
    return {
      deliveryId: `undecodable:${bodyHash(rawBody)}`,
      workspaceExternalId: UNKNOWN_TEAM,
      changes: [],
      followUps: [],
    };
  }
  const delivery = decoded.right;
  switch (delivery.type) {
    case "url_verification":
      return {
        deliveryId: `url_verification:${bodyHash(rawBody)}`,
        workspaceExternalId: UNKNOWN_TEAM,
        challenge: delivery.challenge,
        changes: [],
        followUps: [],
      };
    case "app_rate_limited":
      return {
        deliveryId: `app_rate_limited:${delivery.team_id}:${delivery.minute_rate_limited}`,
        workspaceExternalId: ExternalId.make(delivery.team_id),
        changes: [],
        followUps: [{ _tag: "ReconcileAll" }],
      };
    default: {
      const teamId = ExternalId.make(delivery.team_id);
      const mapped = eventChanges(delivery.event, {
        teamId,
        authorizedMemberIds: authorizedMembers(delivery),
      });
      return {
        deliveryId: delivery.event_id,
        workspaceExternalId: teamId,
        changes: mapped.changes,
        followUps: mapped.followUps,
      };
    }
  }
};

const iconOf = (icon: Readonly<Record<string, unknown>> | undefined) => {
  const url = icon?.image_132 ?? icon?.image_88 ?? icon?.image_68;
  return typeof url === "string" && icon?.image_default !== true ? url : null;
};

export const makeSlackProvider = Effect.gen(function* () {
  const config = yield* SlackConfig;
  const wire = yield* SlackWire;
  const http = yield* HttpClient.HttpClient;
  const identities = yield* Ref.make(new Map<string, typeof AuthTest.Type>());
  const titles = yield* Ref.make<ReadonlyMap<string, string>>(new Map());

  const identify = (token: Redacted.Redacted) =>
    Effect.gen(function* () {
      const key = Redacted.value(token);
      const known = (yield* Ref.get(identities)).get(key);
      if (known !== undefined) {
        return known;
      }
      const who = yield* wire.call("auth.test", {}, AuthTest, {
        token,
        teamId: null,
      });
      yield* Ref.update(identities, (map) => new Map(map).set(key, who));
      return who;
    });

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
    decode: (request) => Effect.succeed(decodeSlackDelivery(request.rawBody)),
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
          iconUrl: iconOf(team.icon),
          enterpriseExternalId: team.enterprise_id ?? null,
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
        Effect.catchTags({
          AuthRevoked: () => Effect.void,
          SlackApiError: () => Effect.void,
        }),
        Effect.mapError(readError),
        Effect.withSpan("SlackProvider.revoke")
      ),
    session: (token) =>
      makeSession(
        { wire, http, identify, titles, appListed: config.appListed },
        token
      ),
    historyThrottled: !config.appListed,
    tokenless: false,
    act: (request) =>
      Effect.gen(function* () {
        if (Option.isNone(config.botToken)) {
          return yield* new Rejected({ reason: "our app is not installed" });
        }
        const token = config.botToken.value;
        const bot = yield* identify(token);
        if (bot.team_id !== request.workspaceExternalId) {
          return yield* new Rejected({
            reason: "Avazal's Slack app isn't installed in this workspace",
          });
        }
        const stamp = serverClock(yield* Clock.currentTimeMillis);
        const resolved = resolveAppAction(request.payload, {
          actionId: request.actionId,
          actorMemberId: request.actorMemberId,
          blockId: request.blockId,
          stamp,
          value: request.value,
        });
        if (resolved._tag === "Unsupported") {
          return yield* new Rejected({ reason: resolved.reason });
        }
        const blocks = JSON.stringify(resolved.blocks);
        const result = yield* wire.call(
          "chat.update",
          {
            channel: request.conversationId,
            ts: request.messageId,
            text: resolved.text,
            blocks,
          },
          UpdatedMessage,
          { token, teamId: bot.team_id }
        );
        return messageChanges(
          request.conversationId,
          result.message ??
            decodeMessage({
              type: "message",
              ts: request.messageId,
              text: resolved.text,
              blocks: resolved.blocks,
            })
        );
      }).pipe(
        Effect.mapError((error) =>
          error._tag === "Rejected" ? error : mapWriteError(error)
        ),
        Effect.withSpan("SlackProvider.act")
      ),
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
