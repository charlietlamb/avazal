import {
  Array as Arr,
  Cache,
  Duration,
  Effect,
  Exit,
  Layer,
  Option,
  Order,
  type Redacted,
} from "effect";
import { Directory } from "../../../api/directory";
import { LedgerDatabase } from "../../../db/ledger-database";
import { OrganizationId } from "../../../schema/ids";
import {
  MAX_TRIGGER_CHANNELS,
  type TriggerChannel,
} from "../../../schema/trigger";
import { SentLog } from "../../../sent/sent-log";
import { ME } from "../../../triggers/destinations";
import {
  CHANNEL_GONE,
  DEFAULT_ZONE,
  NO_BOT,
  NO_SLACK,
  NOT_IN_CHANNEL,
  type Owner,
  REINSTALL,
  refused,
  SendFailed,
  SlackSender,
  type SourceEvent,
} from "../../../triggers/slack-sender";
import { readDmRoute } from "../store/connection-repository";
import { type Holder, SlackConnections } from "../store/slack-connections";
import { isRevoked, SlackApi, type SlackFailure } from "./slack-api";
import {
  chatGetPermalink,
  chatPostMessage,
  conversationsInfo,
  everyChannel,
  isRestricted,
  publicConversations,
  usersInfo,
  usersLookupByEmail,
} from "./slack-methods";

const PERMALINKS = 10_000;
const PERMALINK_TTL = Duration.days(1);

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
const OUT_OF_CHANNEL: ReadonlyMap<string, string> = new Map([
  ["slack:not_in_channel", NOT_IN_CHANNEL],
  ["slack:channel_not_found", CHANNEL_GONE],
  ["slack:is_archived", CHANNEL_GONE],
]);

export const sendFailureOf = (failure: SlackFailure): SendFailed => {
  if (failure._tag === "SlackUnreachable") {
    return new SendFailed({
      reason: "slack_unreachable",
      retryable: true,
      maybeSent: true,
    });
  }
  if (isRevoked(failure) || NEEDS_REINSTALL.has(failure.code)) {
    return refused(REINSTALL);
  }
  return new SendFailed({
    reason: `slack:${failure.code}`,
    retryable: TRANSIENT.has(failure.code),
    maybeSent: MAYBE_SENT.has(failure.code),
  });
};

const storeDown = new SendFailed({
  reason: "store_unavailable",
  retryable: true,
  maybeSent: false,
});

const lookupFailureOf = (failure: SlackFailure) =>
  failure._tag === "SlackApiError" && failure.code === "users_not_found"
    ? refused(NO_SLACK)
    : sendFailureOf(failure);

const isSlackPermalink = (value: string) => {
  if (!URL.canParse(value)) {
    return false;
  }
  const { protocol, hostname, username, password } = new URL(value);
  return (
    protocol === "https:" &&
    hostname.endsWith(".slack.com") &&
    username === "" &&
    password === ""
  );
};

const outOfChannel = (failed: SendFailed) => {
  const reason = OUT_OF_CHANNEL.get(failed.reason);
  return reason === undefined ? failed : refused(reason);
};

export const SlackBotSenderLive = Layer.effect(
  SlackSender,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const connections = yield* SlackConnections;
    const directory = yield* Directory;
    const api = yield* SlackApi;
    const sentLog = yield* SentLog;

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

    const botOf = (orgId: string, sourceId: string) =>
      connections.holder(orgId, sourceId, { bot: true }).pipe(
        Effect.mapError(() => storeDown),
        Effect.flatMap(
          Option.match({
            onNone: () => Effect.fail(refused(NO_BOT)),
            onSome: Effect.succeed,
          })
        )
      );

    const post = (
      sourceId: string,
      bot: Holder,
      message: Parameters<typeof chatPostMessage>[2]
    ) =>
      chatPostMessage(sourceId, bot, message).pipe(
        Effect.mapError((failure) =>
          failure._tag === "PersonalWriteRefused"
            ? refused(NO_BOT)
            : sendFailureOf(failure)
        )
      );

    const routeOf = ({ orgId, ownerId }: Owner, source?: SourceEvent) =>
      Effect.gen(function* () {
        const route = yield* readDmRoute(db, orgId, ownerId, source).pipe(
          Effect.mapError(() => storeDown)
        );
        if (Option.isNone(route)) {
          return yield* refused(NO_BOT);
        }
        const sourceId = route.value.source_id;
        const bot = yield* botOf(orgId, sourceId);
        return {
          sourceId,
          bot,
          ownerSlackId: route.value.slack_user_id,
          canPreview: route.value.can_preview,
        };
      });

    const slackIdOf = (
      owner: Owner,
      {
        sourceId,
        bot,
        ownerSlackId,
      }: Effect.Effect.Success<ReturnType<typeof routeOf>>
    ) =>
      ownerSlackId === null
        ? recipient(owner.orgId, owner.ownerId, sourceId, bot.token)
        : Effect.succeed(ownerSlackId);

    const toOwner = (owner: Owner, text: string, unfurl: boolean | undefined) =>
      Effect.gen(function* () {
        const route = yield* routeOf(owner);
        const channel = yield* slackIdOf(owner, route);
        const sent = yield* post(route.sourceId, route.bot, {
          channel,
          text,
          unfurl_links: unfurl,
        });
        return {
          sent,
          sourceId: route.sourceId,
          text,
          personId: owner.ownerId,
        };
      });

    const visible = (owner: Owner, source: SourceEvent) =>
      routeOf(owner, source).pipe(
        Effect.map(
          ({ canPreview, ownerSlackId }) => canPreview && ownerSlackId !== null
        ),
        Effect.orElseSucceed(() => false),
        Effect.withSpan("SlackSender.visible", {
          attributes: { orgId: owner.orgId },
        })
      );

    const permalinks = yield* Cache.makeWith({
      capacity: PERMALINKS,
      lookup: (key: string) => {
        const [orgId = "", ownerId = "", channel = "", messageTs = ""] =
          key.split("|");
        return routeOf({ orgId, ownerId }).pipe(
          Effect.flatMap(({ sourceId, bot }) =>
            chatGetPermalink(sourceId, bot.token, channel, messageTs)
          ),
          Effect.option,
          Effect.map(Option.filter(isSlackPermalink)),
          Effect.provideService(SlackApi, api)
        );
      },
      timeToLive: (exit) =>
        Exit.isSuccess(exit) && Option.isSome(exit.value)
          ? PERMALINK_TTL
          : Duration.zero,
    });

    const permalink = (owner: Owner, channel: string, messageTs: string) =>
      permalinks
        .get([owner.orgId, owner.ownerId, channel, messageTs].join("|"))
        .pipe(
          Effect.withSpan("SlackSender.permalink", {
            attributes: { orgId: owner.orgId },
          })
        );

    const toChannel = (
      owner: Owner,
      channel: string,
      text: string,
      unfurl: boolean | undefined
    ) =>
      Effect.gen(function* () {
        const { sourceId, bot } = yield* routeOf(owner);
        const current = yield* conversationsInfo(
          sourceId,
          bot.token,
          channel
        ).pipe(
          Effect.mapError((failure) => {
            const { reason, retryable } = outOfChannel(sendFailureOf(failure));
            return new SendFailed({ reason, retryable, maybeSent: false });
          })
        );
        if (
          current.id !== channel ||
          isRestricted(current) ||
          current.is_archived
        ) {
          return yield* refused(CHANNEL_GONE);
        }
        if (!current.is_member) {
          return yield* refused(NOT_IN_CHANNEL);
        }
        const sent = yield* post(sourceId, bot, {
          channel,
          text,
          unfurl_links: unfurl,
        }).pipe(Effect.mapError(outOfChannel));
        return {
          sent,
          sourceId,
          text,
          personId: undefined as string | undefined,
        };
      });

    const byName = Order.mapInput(
      Order.string,
      ({ name }: TriggerChannel) => name
    );

    const channels = (owner: Owner) =>
      routeOf(owner).pipe(
        Effect.flatMap(({ sourceId, bot }) =>
          everyChannel(publicConversations)(sourceId, bot.token).pipe(
            Effect.mapError(sendFailureOf)
          )
        ),
        Effect.map((found) =>
          Arr.sort(
            found
              .filter((channel) => !isRestricted(channel))
              .map(({ id, name }) => ({ id, name })),
            byName
          ).slice(0, MAX_TRIGGER_CHANNELS)
        ),
        Effect.catchIf(
          ({ reason }) => reason === NO_BOT,
          () => Effect.succeed([])
        ),
        Effect.provideService(SlackApi, api),
        Effect.withSpan("SlackSender.channels", {
          attributes: { orgId: owner.orgId },
        })
      );

    const zone = (owner: Owner) =>
      Effect.gen(function* () {
        const route = yield* routeOf(owner);
        const user = yield* slackIdOf(owner, route);
        const found = yield* usersInfo(route.sourceId, route.bot.token, user);
        return found.timeZone ?? DEFAULT_ZONE;
      }).pipe(
        Effect.provideService(SlackApi, api),
        Effect.orElseSucceed(() => DEFAULT_ZONE),
        Effect.withSpan("SlackSender.zone", {
          attributes: { orgId: owner.orgId },
        })
      );

    return SlackSender.of({
      channels,
      zone,
      permalink,
      visible,
      send: ({ destination, text, reason, refs, unfurl, ...owner }) =>
        (destination === ME
          ? toOwner(owner, text, unfurl)
          : toChannel(owner, destination, text, unfurl)
        ).pipe(
          Effect.tap(({ sent, sourceId, text: posted, personId }) =>
            sentLog.record({
              orgId: owner.orgId,
              sourceId,
              personId,
              reason,
              refs,
              channel: sent.channel,
              ts: sent.ts,
              text: posted,
            })
          ),
          Effect.map(({ sent }) => sent),
          Effect.provideService(SlackApi, api),
          Effect.withSpan("SlackSender.send", {
            attributes: { orgId: owner.orgId, toChannel: destination !== ME },
          })
        ),
    });
  })
);
