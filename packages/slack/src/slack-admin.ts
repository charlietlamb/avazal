import type { ChatChange } from "@avazal/chat/changes";
import type {
  ChangePage,
  ChannelPage,
  ChatSession,
  ConversationLifecycle,
  ConversationPatch,
  ProfilePatch,
} from "@avazal/chat/chat-provider";
import type { ChatProviderError, ChatWriteError } from "@avazal/chat/errors";
import { ExternalId } from "@avazal/schema/chat-ids";
import { Effect, Option, type Schema } from "effect";
import { conversationChanges } from "./mapping/conversation";
import { toId } from "./mapping/ids";
import { searchMatch, slackSearchQuery } from "./mapping/search";
import {
  ConversationInfo,
  ConversationMembers,
  ConversationsList,
  SearchMessages,
  TeamInfo,
  Usergroups,
} from "./schemas/responses";
import { makeUsergroupWrites } from "./slack-usergroups";
import type { SlackMethod } from "./tiers";
import { nextCursor, type Params } from "./wire";

type Call<E> = <A, I>(
  method: SlackMethod,
  params: Params,
  schema: Schema.Schema<A, I>
) => Effect.Effect<{ readonly result: A; readonly self: ExternalId }, E>;

export interface AdminDeps {
  readonly conversationInfo: (
    conversationId: ExternalId
  ) => Effect.Effect<ChangePage, ChatProviderError>;
  readonly now: Effect.Effect<Date>;
  readonly read: Call<ChatProviderError>;
  readonly self: Effect.Effect<ExternalId, ChatProviderError>;
  readonly write: Call<ChatWriteError>;
  readonly writeVoid: (
    method: SlackMethod,
    params: Params,
    settled?: ReadonlySet<string>
  ) => Effect.Effect<void, ChatWriteError>;
}

type AdminMethods = Pick<
  ChatSession,
  | "conversationMembers"
  | "createConversation"
  | "invite"
  | "kick"
  | "lifecycle"
  | "listChannels"
  | "listUsergroups"
  | "mutateUsergroup"
  | "searchMessages"
  | "setProfile"
  | "teamInfo"
  | "updateConversation"
>;

const CHANNEL_TYPES = "public_channel,private_channel";
const PAGE_SIZE = 200;
const MEMBER_PAGE = 1000;

const ALREADY_IN: ReadonlySet<string> = new Set(["already_in_channel"]);
const NOT_IN: ReadonlySet<string> = new Set(["not_in_channel"]);
const ALREADY_ARCHIVED: ReadonlySet<string> = new Set(["already_archived"]);
const NOT_ARCHIVED: ReadonlySet<string> = new Set(["not_archived"]);

const LIFECYCLE_METHODS: Readonly<
  Record<
    ConversationLifecycle,
    { readonly method: SlackMethod; readonly settled: ReadonlySet<string> }
  >
> = {
  join: { method: "conversations.join", settled: ALREADY_IN },
  leave: { method: "conversations.leave", settled: NOT_IN },
  archive: { method: "conversations.archive", settled: ALREADY_ARCHIVED },
  unarchive: { method: "conversations.unarchive", settled: NOT_ARCHIVED },
  close: { method: "conversations.close", settled: new Set() },
};

const iconOf = (icon: Readonly<Record<string, unknown>> | undefined) => {
  const value = icon?.image_132 ?? icon?.image_88 ?? icon?.image_68;
  return typeof value === "string" ? value : null;
};

const profileJson = (patch: ProfilePatch) =>
  JSON.stringify({
    ...(patch.name === undefined ? {} : { real_name: patch.name }),
    ...(patch.displayName === undefined
      ? {}
      : { display_name: patch.displayName }),
    ...(patch.title === undefined ? {} : { title: patch.title }),
    ...(patch.pronouns === undefined ? {} : { pronouns: patch.pronouns }),
  });

export const makeAdmin = (deps: AdminDeps): AdminMethods => {
  const { read, write, writeVoid, conversationInfo, now, self } = deps;

  const memberIds = (conversationId: ExternalId) => {
    const step = (
      cursor: string | undefined,
      collected: readonly ExternalId[]
    ): Effect.Effect<readonly ExternalId[], ChatProviderError> =>
      Effect.flatMap(
        read(
          "conversations.members",
          { channel: conversationId, limit: MEMBER_PAGE, cursor },
          ConversationMembers
        ),
        ({ result }) => {
          const all = [
            ...collected,
            ...result.members.flatMap((id) => toId(id) ?? []),
          ];
          return Option.match(nextCursor(result), {
            onNone: () => Effect.succeed(all),
            onSome: (next) => step(next, all),
          });
        }
      );
    return step(undefined, []);
  };

  const membership = (
    conversationId: ExternalId,
    state: "joined" | "left",
    closed?: boolean
  ) =>
    Effect.gen(function* () {
      const at = yield* now;
      const memberId = yield* self;
      const change: ChatChange = {
        _tag: "MembershipSet",
        conversationId,
        memberId,
        state,
        ...(closed === undefined ? {} : { closed }),
        at,
      };
      return [change];
    });

  return {
    mutateUsergroup: makeUsergroupWrites(deps),
    listChannels: (cursor) =>
      Effect.gen(function* () {
        const { result, self } = yield* read(
          "conversations.list",
          {
            types: CHANNEL_TYPES,
            exclude_archived: false,
            limit: PAGE_SIZE,
            cursor: Option.getOrUndefined(cursor),
          },
          ConversationsList
        );
        const at = yield* now;
        return {
          changes: result.channels.flatMap((channel) =>
            conversationChanges(channel, self, at)
          ),
          next: nextCursor(result),
          memberCounts: new Map(
            result.channels.map(
              (channel) => [channel.id, channel.num_members ?? 0] as const
            )
          ),
        } satisfies ChannelPage;
      }),
    createConversation: (request) =>
      Effect.gen(function* () {
        const { result, self } = yield* write(
          "conversations.create",
          { name: request.name, is_private: request.private },
          ConversationInfo
        );
        const id = ExternalId.make(result.channel.id);
        if (request.purpose !== undefined && request.purpose !== "") {
          yield* writeVoid("conversations.setPurpose", {
            channel: id,
            purpose: request.purpose,
          });
        }
        const info = yield* conversationInfo(id);
        return info.changes.length > 0
          ? info
          : {
              changes: conversationChanges(
                { ...result.channel, is_member: true },
                self,
                yield* now
              ),
              next: Option.none(),
            };
      }),
    updateConversation: (conversationId, patch: ConversationPatch) =>
      Effect.gen(function* () {
        if (patch.name !== undefined) {
          yield* writeVoid("conversations.rename", {
            channel: conversationId,
            name: patch.name,
          });
        }
        if (patch.topic !== undefined) {
          yield* writeVoid("conversations.setTopic", {
            channel: conversationId,
            topic: patch.topic,
          });
        }
        if (patch.purpose !== undefined) {
          yield* writeVoid("conversations.setPurpose", {
            channel: conversationId,
            purpose: patch.purpose,
          });
        }
        return yield* conversationInfo(conversationId);
      }),
    lifecycle: (conversationId, action) =>
      Effect.gen(function* () {
        const { method, settled } = LIFECYCLE_METHODS[action];
        yield* writeVoid(method, { channel: conversationId }, settled);
        switch (action) {
          case "leave":
            return yield* membership(conversationId, "left");
          case "close":
            return yield* membership(conversationId, "joined", true);
          default:
            return (yield* conversationInfo(conversationId)).changes;
        }
      }),
    conversationMembers: (conversationId) =>
      Effect.map(memberIds(conversationId), (ids) => ({
        changes: [
          { _tag: "ConversationMembersSet", conversationId, memberIds: ids },
        ],
        next: Option.none(),
      })),
    invite: (conversationId, ids) =>
      writeVoid(
        "conversations.invite",
        { channel: conversationId, users: ids.join(",") },
        ALREADY_IN
      ),
    kick: (conversationId, memberId) =>
      writeVoid(
        "conversations.kick",
        { channel: conversationId, user: memberId },
        NOT_IN
      ),
    listUsergroups: () =>
      Effect.map(
        read(
          "usergroups.list",
          { include_users: true, include_disabled: true },
          Usergroups
        ),
        ({ result }) => ({
          changes: [
            {
              _tag: "UsergroupsSet",
              usergroups: result.usergroups.flatMap((group) => {
                const externalId = toId(group.id);
                return externalId === null
                  ? []
                  : [
                      {
                        externalId,
                        disabled: (group.date_delete ?? 0) !== 0,
                        handle: group.handle,
                        name: group.name === "" ? group.handle : group.name,
                        description:
                          group.description === undefined ||
                          group.description === ""
                            ? null
                            : group.description,
                        memberIds: group.users.flatMap(
                          (user) => toId(user) ?? []
                        ),
                      },
                    ];
              }),
            },
          ],
          next: Option.none(),
        })
      ),
    searchMessages: (query) =>
      Effect.map(
        read(
          "search.messages",
          {
            query: slackSearchQuery(query),
            count: query.count,
            sort: "timestamp",
            sort_dir: "desc",
          },
          SearchMessages
        ),
        ({ result }) => ({
          matches: result.messages.matches.flatMap(
            (match) => searchMatch(match) ?? []
          ),
          total: result.messages.total,
        })
      ),
    setProfile: (patch) =>
      writeVoid("users.profile.set", { profile: profileJson(patch) }),
    teamInfo: (teamId) =>
      Effect.map(
        read("team.info", { team: teamId }, TeamInfo),
        ({ result }) => ({
          changes: [
            {
              _tag: "OrgUpserted",
              org: {
                externalId: ExternalId.make(result.team.id),
                name: result.team.name,
                domain: result.team.domain ?? null,
                iconUrl: iconOf(result.team.icon),
                isHome: false,
              },
            },
          ],
          next: Option.none(),
        })
      ),
  };
};
