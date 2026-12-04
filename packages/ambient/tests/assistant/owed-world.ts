import type { ChatChange, IncomingMessage } from "@avazal/chat/domain/changes";
import { ChatAccounts } from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { Database } from "@avazal/db/client";
import { chatConversation, chatTracking } from "@avazal/db/schema";
import { seedMember, seedOrganization } from "@avazal/db/testing/fixtures";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { OwedCursor, OwedItem } from "@avazal/schema/assistant/owed";
import type { MemberKind, SharedState } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type { Member } from "@avazal/schema/principal";
import { eq } from "drizzle-orm";
import { Chunk, Effect, Option, Stream } from "effect";
import { LabelStore } from "../../src/repositories/label-store";
import { Owed } from "../../src/services/assistant/owed";
import { label } from "../label-fixture";

export const NOW = Math.floor(Date.now() / 1000) * 1000;
const DAY = 86_400_000;

export const x = (value: string) => ExternalId.make(value);

export const A = x("U0A");
export const B = x("U0B");
export const CUSTOMER = x("U0CUST");
export const PARTNER = x("U0ACME2");
export const BOT = x("U0BOT");
export const A_ELSEWHERE = x("U1A");
export const COLLEAGUE_ELSEWHERE = x("U1X");

export const ENG = x("C0ENG");
export const ACME = x("C0ACME");
export const DM_B = x("D0B");
export const DM_BOT = x("D0BOT");
export const PRIVATE = x("C0PRIV");
export const ELSEWHERE = x("C1ENG");

const CUSTOMER_ORG = x("E0ACME");

export const bulk = (count: number) =>
  Array.from({ length: count }, (_, index) => x(`C0BULK${index}`));

let clock = Math.floor(NOW / 1000) - 3600;

const nextId = () => {
  clock += 1;
  return `${clock}.000100`;
};

export const person = (
  externalId: ExternalId,
  kind: MemberKind = "person",
  orgExternalId: ExternalId | null = null
): ChatChange => ({
  _tag: "MemberUpserted",
  member: {
    externalId,
    orgExternalId,
    kind,
    name: externalId,
    displayName: null,
    title: null,
    email: null,
    avatarUrl: null,
    avatarImages: [],
    timeZone: null,
    pronouns: null,
    fields: [],
    status: null,
    deleted: false,
    guest: false,
    admin: false,
  },
});

export const conversation = (
  externalId: ExternalId,
  kind: "channel" | "dm",
  shared: SharedState = "none"
): ChatChange => ({
  _tag: "ConversationUpserted",
  conversation: {
    externalId,
    kind,
    name: externalId.toLowerCase(),
    topic: null,
    purpose: null,
    dmMemberId: null,
    shared,
    archived: false,
    readOnly: false,
    postingRestricted: false,
    threadsRestricted: false,
    tabs: [],
    huddle: null,
  },
});

const membership = (
  conversationId: ExternalId,
  memberId: ExternalId,
  state: "joined" | "left" = "joined",
  at = new Date(0)
): ChatChange => ({
  _tag: "MembershipSet",
  conversationId,
  memberId,
  state,
  at,
});

export const members = (
  conversationId: ExternalId,
  ids: readonly ExternalId[]
): ChatChange[] => ids.map((id) => membership(conversationId, id));

const content = (text: string, mention?: ExternalId): RichText => ({
  blocks: [
    {
      _tag: "Section",
      inlines: [
        ...(mention === undefined
          ? []
          : [{ _tag: "MemberMention" as const, memberId: mention }]),
        { _tag: "Text", text },
      ],
    },
  ],
});

const threadOf = (rootId: string): IncomingMessage["thread"] => ({
  rootId: x(rootId),
  replyCount: 0,
  replyMemberIds: [],
  latestReplyAt: null,
  broadcast: false,
  locked: false,
});

export interface Said {
  readonly external: string;
  readonly ref: MessageRef;
}

export interface SayOptions {
  readonly edited?: Said;
  readonly mention?: ExternalId;
  readonly thread?: string;
}

export interface AskOptions extends SayOptions {
  readonly ageDays?: number;
  readonly asksActionP?: number | null;
  readonly type?: "bug" | "other";
}

const workspaceOf = (
  owner: Member,
  slug: string,
  externalId: string,
  domain: string | null,
  accounts: readonly (readonly [Member, ExternalId])[]
) =>
  Effect.gen(function* () {
    const chat = yield* ChatAccounts;
    const workspaceId = yield* chat.upsertWorkspace({
      organizationId: owner.organizationId,
      provider: "sandbox",
      externalId: x(externalId),
      name: slug,
      domain,
      iconUrl: null,
      ownAppId: null,
      plan: null,
      status: "live",
    });
    yield* Effect.forEach(accounts, ([member, memberExternalId]) =>
      chat.upsertAccount({
        workspaceId,
        organizationId: owner.organizationId,
        userId: member.userId,
        authAccountId: null,
        memberExternalId,
        scope: null,
      })
    );
    return workspaceId;
  });

export const world = (slug: string, channels = 0) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const store = yield* ChatStore;
    const labels = yield* LabelStore;
    const owed = yield* Owed;
    const a = yield* seedOrganization(slug);
    const b = yield* seedMember(a.organizationId, `${slug}-b`);
    const home = yield* workspaceOf(a, slug, `T0${slug}`, slug, [
      [a, A],
      [b, B],
    ]);
    const away = yield* workspaceOf(a, `${slug}-away`, `T1${slug}`, null, [
      [a, A_ELSEWHERE],
    ]);
    yield* store.apply(home, [
      {
        _tag: "OrgUpserted",
        org: {
          externalId: CUSTOMER_ORG,
          name: "Acme Corp",
          domain: "acme",
          iconUrl: null,
          isHome: false,
        },
      },
      person(A),
      person(B),
      person(CUSTOMER, "person", CUSTOMER_ORG),
      person(PARTNER, "person", CUSTOMER_ORG),
      person(BOT, "bot"),
      conversation(ENG, "channel"),
      conversation(ACME, "channel", "external"),
      conversation(DM_B, "dm"),
      conversation(DM_BOT, "dm"),
      conversation(PRIVATE, "channel"),
      ...members(ENG, [A, B]),
      ...members(ACME, [A, B, CUSTOMER, PARTNER]),
      ...members(DM_B, [A, B]),
      ...members(DM_BOT, [A, BOT]),
      ...members(PRIVATE, [B]),
      ...bulk(channels).flatMap((id) => [
        conversation(id, "channel"),
        ...members(id, [A, B]),
      ]),
    ]);
    yield* store.apply(away, [
      person(A_ELSEWHERE),
      person(COLLEAGUE_ELSEWHERE),
      conversation(ELSEWHERE, "channel"),
      ...members(ELSEWHERE, [A_ELSEWHERE, COLLEAGUE_ELSEWHERE]),
    ]);
    const rows = yield* Effect.promise(() =>
      db
        .select({
          id: chatConversation.id,
          externalId: chatConversation.externalId,
          workspaceId: chatConversation.workspaceId,
        })
        .from(chatConversation)
        .where(eq(chatConversation.organizationId, a.organizationId))
    );
    const internal = new Map(rows.map((row) => [row.externalId, row]));
    const placeOf = (externalId: ExternalId) => {
      const row = internal.get(externalId);
      if (row === undefined) {
        throw new Error(`no conversation ${externalId}`);
      }
      return row;
    };
    const workspaceFor = (externalId: ExternalId) =>
      externalId === ELSEWHERE ? away : home;

    const say = (
      where: ExternalId,
      author: ExternalId,
      text: string,
      options: SayOptions = {}
    ) =>
      Effect.gen(function* () {
        const id = options.edited?.external ?? nextId();
        const sentAt = new Date(Number(id) * 1000);
        yield* store.apply(workspaceFor(where), [
          {
            _tag: "MessageUpserted",
            conversationId: where,
            message: {
              id: x(id),
              sentAt,
              author: { _tag: "Member", memberId: author },
              kind: "message",
              system: null,
              content: content(text, options.mention),
              attachments: [],
              thread:
                options.thread === undefined ? null : threadOf(options.thread),
              editedAt: options.edited === undefined ? null : new Date(NOW),
              restricted: null,
              fileIds: [],
            },
          },
        ]);
        return {
          external: id,
          ref: {
            source: "chat",
            conversationId: placeOf(where).id,
            id,
          },
        } satisfies Said;
      });

    const labelled = (said: Said, options: AskOptions = {}) =>
      labels.insert(
        a.organizationId,
        label({
          message: said.ref,
          type: options.type ?? "other",
          policyVersion: 2,
          ...(options.asksActionP === null
            ? {}
            : { asksActionP: options.asksActionP ?? 0.9 }),
        }),
        options.thread ?? null,
        new Date(NOW - (options.ageDays ?? 0) * DAY)
      );

    const ask = (
      where: ExternalId,
      author: ExternalId,
      text: string,
      options: AskOptions = {}
    ) =>
      Effect.gen(function* () {
        const said = yield* say(where, author, text, options);
        yield* labelled(said, options);
        return said;
      });

    const follow = (where: ExternalId, memberId: ExternalId, rootId: string) =>
      store.apply(workspaceFor(where), [
        {
          _tag: "ThreadStateSet",
          conversationId: where,
          rootId: x(rootId),
          memberId,
          following: true,
          lastRead: null,
          rewind: false,
          source: "provider",
        },
      ]);

    const leave = (where: ExternalId, memberId: ExternalId) =>
      store.apply(workspaceFor(where), [
        membership(where, memberId, "left", new Date(NOW)),
      ]);

    const claim = (said: Said, by: Member) =>
      Effect.promise(() =>
        db.insert(chatTracking).values({
          organizationId: a.organizationId,
          conversationId: said.ref.conversationId,
          messageId: said.ref.id,
          workspaceId: home,
          state: "claimed",
          ownerMemberId: by.memberId,
          source: "avazal",
          openedAt: new Date(NOW),
          updatedAt: new Date(NOW),
        })
      );

    const everything = (viewer: Member) =>
      Stream.paginateEffect(Option.none<OwedCursor>(), (cursor) =>
        Effect.map(
          owed.page(
            viewer,
            Option.isSome(cursor) ? { cursor: cursor.value } : {}
          ),
          (found) =>
            [
              found.items,
              Option.map(Option.fromNullable(found.next), Option.some),
            ] as const
        )
      ).pipe(
        Stream.flattenIterables,
        Stream.runCollect,
        Effect.map(Chunk.toReadonlyArray)
      );

    const ids = (viewer: Member) =>
      Effect.map(everything(viewer), (items) =>
        items.map((item: OwedItem) => item.ref.id)
      );

    return {
      a,
      b,
      home,
      placeOf,
      ask,
      claim,
      everything,
      follow,
      ids,
      labelled,
      leave,
      owed,
      say,
    };
  });
