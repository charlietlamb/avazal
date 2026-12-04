import { ChatAccounts } from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { Database } from "@avazal/db/client";
import { chatAccount, chatConversation } from "@avazal/db/schema";
import { seedMember, seedOrganization } from "@avazal/db/testing/fixtures";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { SharedState } from "@avazal/schema/chat/chat";
import { toConversationId } from "@avazal/schema/chat/ids";
import type { Inline } from "@avazal/schema/chat/messages/rich-text";
import { refKey } from "@avazal/schema/refs/object-ref";
import { and, eq, inArray } from "drizzle-orm";
import { Array as Arr, Clock, Effect } from "effect";
import { messageObject } from "../../src/domain/links/message-object";
import { LabelArrivals } from "../../src/ports/label-arrivals";
import { LabelStore } from "../../src/repositories/label-store";
import { ReceiptStore } from "../../src/repositories/receipt-store";
import { label } from "../label-fixture";
import { queue } from "../support/effects-harness";
import { conversation, members, person, x } from "./owed-world";

export const CUSTOMER = x("U0CUST");
const CUSTOMER_ORG = x("E0ACME");
const LOUD = 1;

export interface Said {
  readonly external: string;
  readonly ref: MessageRef;
}

export interface AskOptions {
  readonly incident?: boolean;
  readonly mentions?: readonly Inline[];
  readonly thread?: string;
  readonly type?: "bug" | "other";
}

export const mentionOf = (memberId: string): Inline => ({
  _tag: "MemberMention",
  memberId: x(memberId),
});

export const groupOf = (groupId: string): Inline => ({
  _tag: "GroupMention",
  groupId: x(groupId),
});

export const arrivalWorld = (slug: string, count: number) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const chat = yield* ChatAccounts;
    const store = yield* ChatStore;
    const labels = yield* LabelStore;
    const receipts = yield* ReceiptStore;
    const arrivals = yield* LabelArrivals;
    const base = yield* Clock.currentTimeMillis;
    let clock = Math.floor(base / 1000) - 3600;
    const nextId = () => {
      clock += 1;
      return `${clock}.000100`;
    };

    const owner = yield* seedOrganization(slug);
    const others = yield* Effect.forEach(
      Arr.range(1, count - 1),
      (index) => seedMember(owner.organizationId, `${slug}-${index}`),
      { concurrency: 10 }
    );
    const people = [owner, ...others];
    const external = (index: number) => x(`U0P${index}`);
    const workspaceId = yield* chat.upsertWorkspace({
      organizationId: owner.organizationId,
      provider: "sandbox",
      externalId: x(`T0${slug}`),
      name: slug,
      domain: slug,
      iconUrl: null,
      ownAppId: null,
      plan: null,
      status: "live",
    });
    yield* Effect.forEach(
      people,
      (member, index) =>
        chat.upsertAccount({
          workspaceId,
          organizationId: owner.organizationId,
          userId: member.userId,
          authAccountId: null,
          memberExternalId: external(index),
          scope: null,
        }),
      { concurrency: 10 }
    );
    yield* store.apply(workspaceId, [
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
      ...people.map((_, index) => person(external(index))),
      person(CUSTOMER, "person", CUSTOMER_ORG),
    ]);

    const open = (
      where: string,
      kind: "channel" | "dm",
      joined: readonly string[],
      shared: SharedState = "none"
    ) =>
      store.apply(workspaceId, [
        conversation(x(where), kind, shared),
        ...members(
          x(where),
          joined.map((id) => x(id))
        ),
      ]);

    const crowd = (prefix: string, size: number) =>
      Effect.map(
        store.apply(
          workspaceId,
          Arr.range(1, size).map((index) => person(x(`${prefix}${index}`)))
        ),
        () => Arr.range(1, size).map((index) => `${prefix}${index}`)
      );

    const group = (groupId: string, memberIds: readonly string[]) =>
      store.apply(workspaceId, [
        {
          _tag: "UsergroupsSet",
          usergroups: [
            {
              externalId: x(groupId),
              handle: groupId,
              name: groupId,
              description: null,
              memberIds: memberIds.map((id) => x(id)),
            },
          ],
        },
      ]);

    const conversationOf = (where: string) =>
      Effect.map(
        Effect.promise(() =>
          db
            .select({ id: chatConversation.id })
            .from(chatConversation)
            .where(
              and(
                eq(chatConversation.workspaceId, workspaceId),
                eq(chatConversation.externalId, where)
              )
            )
        ),
        (rows) => rows[0]?.id ?? ""
      );

    const say = (
      where: string,
      author: string,
      text: string,
      options: AskOptions = {}
    ) =>
      Effect.gen(function* () {
        const id = nextId();
        yield* store.apply(workspaceId, [
          {
            _tag: "MessageUpserted",
            conversationId: x(where),
            message: {
              id: x(id),
              sentAt: new Date(Number(id) * 1000),
              author: { _tag: "Member", memberId: x(author) },
              kind: "message",
              system: null,
              content: {
                blocks: [
                  {
                    _tag: "Section",
                    inlines: [
                      ...(options.mentions ?? []),
                      { _tag: "Text", text },
                    ],
                  },
                ],
              },
              attachments: [],
              thread:
                options.thread === undefined
                  ? null
                  : {
                      rootId: x(options.thread),
                      replyCount: 0,
                      replyMemberIds: [],
                      latestReplyAt: null,
                      broadcast: false,
                      locked: false,
                    },
              editedAt: null,
              restricted: null,
              fileIds: [],
            },
          },
        ]);
        return {
          external: id,
          ref: {
            source: "chat",
            conversationId: yield* conversationOf(where),
            id,
          },
        } satisfies Said;
      });

    const ask = (
      where: string,
      author: string,
      text: string,
      options: AskOptions = {}
    ) =>
      Effect.gen(function* () {
        const said = yield* say(where, author, text, options);
        yield* labels.insert(
          owner.organizationId,
          label({
            message: said.ref,
            type: options.type ?? "other",
            policyVersion: 2,
            asksActionP: LOUD,
            ...(options.incident === true ? { incidentP: LOUD } : {}),
          }),
          options.thread ?? null,
          new Date(base)
        );
        return said;
      });

    const follow = (where: string, memberId: string, rootId: string) =>
      store.apply(workspaceId, [
        {
          _tag: "ThreadStateSet",
          conversationId: x(where),
          rootId: x(rootId),
          memberId: x(memberId),
          following: true,
          lastRead: null,
          rewind: false,
          source: "provider",
        },
      ]);

    const openHome = (...opened: readonly number[]) =>
      Effect.promise(() =>
        db
          .update(chatAccount)
          .set({ homeOpenedAt: new Date(base) })
          .where(
            and(
              eq(chatAccount.workspaceId, workspaceId),
              inArray(
                chatAccount.memberExternalId,
                opened.map((index) => external(index))
              )
            )
          )
      );

    const openHomeForEveryone = openHome(...Arr.range(0, count - 1));

    const owns = (said: Said, index: number) =>
      receipts.insert(
        {
          organizationId: owner.organizationId,
          actorId: people[index]?.userId ?? "",
          recipientId: people[index]?.userId ?? "",
          origin: { stepKey: `owns:${said.external}:${index}` },
          subject: refKey(messageObject(said.ref)),
          target: messageObject(said.ref),
          effect: {
            _tag: "CreateTask",
            conversationId: toConversationId(said.ref.conversationId),
            listId: x("F0TASKS"),
            itemId: x(`Rec${said.external}`),
          },
        },
        new Date(base)
      );

    const arrive = (said: Said) =>
      arrivals.labelled({
        message: said.ref,
        organizationId: owner.organizationId,
      });

    const urgentTo = (said: Said) =>
      Effect.map(
        receipts.forSubjects(owner.organizationId, [
          refKey(messageObject(said.ref)),
        ]),
        (found) =>
          [...found.values()]
            .flat()
            .flatMap(({ effect, recipientId }) =>
              effect._tag === "Notify" &&
              effect.template === "urgent" &&
              recipientId !== null
                ? [recipientId]
                : []
            )
      );

    const refreshed = () =>
      queue.enqueued.flatMap(({ job }) =>
        job._tag === "RefreshHome" ? [job.userId] : []
      );

    const userOf = (index: number) => people[index]?.userId ?? "";

    return {
      arrive,
      ask,
      crowd,
      external,
      follow,
      group,
      open,
      openHome,
      openHomeForEveryone,
      organizationId: owner.organizationId,
      owns,
      people,
      refreshed,
      say,
      urgentTo,
      userOf,
      workspaceId,
    };
  });
