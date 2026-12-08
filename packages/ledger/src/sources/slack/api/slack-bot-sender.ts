import {
  Array as Arr,
  Effect,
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
  DEFAULT_ZONE,
  type Message,
  type Owner,
  refused,
  SendFailed,
  SlackSender,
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

export const NO_SLACK = "no_slack_connection";
export const NO_BOT = "slack_bot_not_connected";
export const REINSTALL = "slack_reinstall_needed";
export const CHANNEL_GONE = "slack_channel_unavailable";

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
const OUT_OF_CHANNEL: ReadonlySet<string> = new Set([
  "slack:not_in_channel",
  "slack:channel_not_found",
  "slack:is_archived",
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

const outOfChannel = (failed: SendFailed) =>
  OUT_OF_CHANNEL.has(failed.reason) ? refused(CHANNEL_GONE) : failed;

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

    const routeOf = (
      { orgId, ownerId }: Owner,
      preview?: Message["slackPreview"]
    ) =>
      Effect.gen(function* () {
        const route = yield* readDmRoute(db, orgId, ownerId, preview).pipe(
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

    const toOwner = (
      owner: Owner,
      text: string,
      preview: Message["slackPreview"],
      unfurl: boolean | undefined
    ) =>
      Effect.gen(function* () {
        const route = yield* routeOf(owner, preview);
        const { sourceId, bot, ownerSlackId, canPreview } = route;
        const channel = yield* slackIdOf(owner, route);
        const previewing =
          canPreview && ownerSlackId !== null && preview !== undefined;
        const posted = previewing ? preview.text : text;
        const sent = yield* post(sourceId, bot, {
          channel,
          text: posted,
          parse: previewing ? "none" : undefined,
          unfurl_links: unfurl,
        });
        return { sent, sourceId, text: posted, personId: owner.ownerId };
      });

    const permalink = (owner: Owner, channel: string, messageTs: string) =>
      routeOf(owner).pipe(
        Effect.flatMap(({ sourceId, bot }) =>
          chatGetPermalink(sourceId, bot.token, channel, messageTs)
        ),
        Effect.option,
        Effect.map(Option.filter(isSlackPermalink)),
        Effect.provideService(SlackApi, api),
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
          current.is_archived ||
          !current.is_member
        ) {
          return yield* refused(CHANNEL_GONE);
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
      send: ({
        destination,
        text,
        slackPreview,
        reason,
        refs,
        unfurl,
        ...owner
      }) =>
        (destination === ME
          ? toOwner(owner, text, slackPreview, unfurl)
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
