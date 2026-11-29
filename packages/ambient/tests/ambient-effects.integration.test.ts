import { expect } from "bun:test";
import { SentNotices } from "@avazal/chat/ports/sent-notices";
import {
  ChatAccounts,
  ChatAccountsLive,
} from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatStore, ChatStoreLive } from "@avazal/chat/repositories/chat-store";
import {
  ChatLater,
  ChatLaterLive,
} from "@avazal/chat/repositories/messages/chat-later";
import { ReminderChangesLive } from "@avazal/chat/services/reminder-changes";
import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { SealedTablesLive } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { ambientReceipt, brainLink, chatConversation } from "@avazal/db/schema";
import { type ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import { ObjectRefs } from "@avazal/schema/refs/object-refs";
import { it } from "@avazal/testing/effect-test";
import { seedMember, seedOrganization } from "@avazal/testing/fixtures";
import { TestDatabase } from "@avazal/testing/test-database";
import { eq } from "drizzle-orm";
import { ConfigProvider, Effect, Layer, Option } from "effect";
import { LabelStoreLive } from "../src/repositories/label-store";
import { LinkStoreLive } from "../src/repositories/link-store";
import { ReceiptStoreLive } from "../src/repositories/receipt-store";
import {
  AmbientEffects,
  AmbientEffectsLive,
} from "../src/services/ambient-effects";
import { BrainLinksLive } from "../src/services/brain-links";
import { SentNoticesLive } from "../src/services/sent-notices";

const x = (value: string) => ExternalId.make(value);
const CHANNEL = x("C0EFFECTS");
const LIST = x("F0BUGS");
const TITLE_FIELD = "Col0TITLE";

const deleted: string[] = [];

const surfaces = Layer.mock(ChatSurfaces, {
  tasks: () =>
    Effect.succeed({
      fields: [
        {
          id: TITLE_FIELD,
          name: "Title",
          type: "text",
          role: "title",
          editable: true,
          system: false,
        },
      ],
    } as never),
  createTask: (_session, _conversation, _list, create) =>
    Effect.succeed({
      id: x(`Rec${Object.keys(create.values).length}${deleted.length}`),
    } as never),
  deleteTask: (_session, _conversation, _list, itemId) =>
    Effect.sync(() => {
      deleted.push(itemId);
    }),
});

const EffectsTestLive = Layer.mergeAll(
  AmbientEffectsLive,
  SentNoticesLive
).pipe(
  Layer.provideMerge(BrainLinksLive),
  Layer.provideMerge(
    Layer.mergeAll(
      LinkStoreLive,
      LabelStoreLive,
      ReceiptStoreLive,
      ChatLaterLive,
      ChatStoreLive,
      ChatAccountsLive,
      surfaces,
      Layer.mock(ObjectRefs, {})
    )
  ),
  Layer.provideMerge(ReminderChangesLive),
  Layer.provideMerge(SealedTablesLive),
  Layer.provideMerge(CryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase),
  Layer.provide(
    Layer.setConfigProvider(
      ConfigProvider.fromMap(
        new Map([["AMBIENT_NOTICES_PER_PERSON", "2"]])
      ).pipe(ConfigProvider.orElse(ConfigProvider.fromEnv))
    )
  )
);

const team = (slug: string) =>
  Effect.gen(function* () {
    const owner = yield* seedOrganization(slug);
    const maya = yield* seedMember(owner.organizationId, `${slug}-maya`);
    const outsider = yield* seedMember(owner.organizationId, `${slug}-out`);
    const accounts = yield* ChatAccounts;
    const workspaceId = yield* accounts.upsertWorkspace({
      organizationId: owner.organizationId,
      provider: "sandbox",
      externalId: x(`T0${slug}`),
      name: slug,
      domain: null,
      iconUrl: null,
      ownAppId: null,
      plan: null,
      status: "live",
    });
    const joined: [Member, string][] = [
      [owner, "U0OWNER"],
      [maya, "U0MAYA"],
    ];
    for (const [member, memberId] of joined) {
      yield* accounts.upsertAccount({
        workspaceId,
        organizationId: owner.organizationId,
        userId: member.userId,
        authAccountId: null,
        memberExternalId: x(memberId),
        scope: null,
      });
    }
    yield* (yield* ChatStore).apply(workspaceId, [
      {
        _tag: "ConversationUpserted",
        conversation: {
          externalId: CHANNEL,
          kind: "channel",
          name: "effects",
          topic: null,
          purpose: null,
          dmMemberId: null,
          shared: "none",
          archived: false,
          readOnly: false,
          postingRestricted: false,
          threadsRestricted: false,
          tabs: [],
          huddle: null,
        },
      },
      ...joined.map(([, memberId]) => ({
        _tag: "MembershipSet" as const,
        conversationId: CHANNEL,
        memberId: x(memberId),
        state: "joined" as const,
        at: new Date(0),
      })),
      {
        _tag: "MessageUpserted",
        conversationId: CHANNEL,
        message: {
          id: x("1.000100"),
          sentAt: new Date(),
          author: { _tag: "Member", memberId: x("U0OWNER") },
          kind: "message",
          system: null,
          content: {
            blocks: [
              {
                _tag: "Section",
                inlines: [{ _tag: "Text", text: "export hangs again" }],
              },
            ],
          },
          attachments: [],
          thread: null,
          editedAt: null,
          restricted: null,
          fileIds: [],
        },
      },
    ]);
    const [row] = yield* Effect.flatMap(Database, (db) =>
      Effect.promise(() =>
        db
          .select({ id: chatConversation.id })
          .from(chatConversation)
          .where(eq(chatConversation.workspaceId, workspaceId))
      )
    );
    const conversationId = row?.id as ConversationId;
    return {
      owner,
      maya,
      outsider,
      message: { conversationId, messageId: x("1.000100") },
    };
  });

const tagOf = <A, E extends { readonly _tag: string }, R>(
  effect: Effect.Effect<A, E, R>
) => Effect.map(Effect.flip(effect), (error) => error._tag);

const step = (stepKey: string) => ({ stepKey });

it.live(EffectsTestLive, 60_000)("ambient effects", (it) => {
  it.effect(
    "links.add is idempotent per step, undoes once, and an undone link stays undone",
    () =>
      Effect.gen(function* () {
        const { owner, maya, message } = yield* team("fx-link");
        const effects = yield* AmbientEffects;
        const input = {
          from: {
            _tag: "Avazal" as const,
            id: message.conversationId as never,
            message: message.messageId,
            thread: null,
          },
          to: {
            _tag: "LinearIssue" as const,
            workspace: "acme",
            identifier: "ENG-412",
          },
          kind: "about" as const,
        };
        const first = yield* effects.link(owner, input, step("s1"));
        const again = yield* effects.link(owner, input, step("s1"));
        expect(again.id).toBe(first.id);

        expect(yield* tagOf(effects.undo(maya, first.id))).toBe(
          "EffectNotUndoable"
        );
        yield* effects.undo(owner, first.id);
        expect(yield* tagOf(effects.undo(owner, first.id))).toBe(
          "EffectNotUndoable"
        );
        expect(yield* tagOf(effects.link(owner, input, step("s2")))).toBe(
          "EffectRejected"
        );
        const rows = yield* Effect.flatMap(Database, (db) =>
          Effect.promise(() =>
            db
              .select({ undoneAt: brainLink.undoneAt })
              .from(brainLink)
              .where(eq(brainLink.organizationId, owner.organizationId))
          )
        );
        expect(rows.map(({ undoneAt }) => undoneAt !== null)).toEqual([true]);
      })
  );

  it.effect(
    "reminders.set undo removes a new reminder and restores an earlier one",
    () =>
      Effect.gen(function* () {
        const { owner, maya, outsider, message } = yield* team("fx-remind");
        const effects = yield* AmbientEffects;
        const later = yield* ChatLater;
        const mayaSession = {
          organizationId: maya.organizationId,
          userId: maya.userId,
        };
        const first = new Date("2030-01-01T09:00:00Z");
        const second = new Date("2030-01-02T09:00:00Z");

        const set = yield* effects.remind(
          owner,
          { ...message, at: first, who: maya.memberId },
          step("r1")
        );
        expect(
          Option.map(
            yield* later.reminder(mayaSession, message),
            (r) => r.remindAt
          )
        ).toEqual(Option.some(first));
        yield* effects.undo(owner, set.id);
        expect(yield* later.reminder(mayaSession, message)).toEqual(
          Option.none()
        );

        yield* later.save(mayaSession, { ...message, remindAt: first });
        const moved = yield* effects.remind(
          owner,
          { ...message, at: second, who: maya.memberId },
          step("r2")
        );
        yield* effects.undo(maya, moved.id);
        expect(
          Option.map(
            yield* later.reminder(mayaSession, message),
            (r) => r.remindAt
          )
        ).toEqual(Option.some(first));

        expect(
          yield* tagOf(
            effects.remind(
              owner,
              { ...message, at: first, who: outsider.memberId },
              step("r3")
            )
          )
        ).toBe("EffectRejected");
      })
  );

  it.effect(
    "notices.send reaches the recipient from a template, stops at the budget, and undo withdraws it",
    () =>
      Effect.gen(function* () {
        const { owner, maya, outsider, message } = yield* team("fx-notice");
        const effects = yield* AmbientEffects;
        const sent = yield* SentNotices;
        const mayaSession = {
          organizationId: maya.organizationId,
          userId: maya.userId,
        };
        const notice = {
          ...message,
          who: maya.memberId,
          template: "needs_you" as const,
        };
        const window = () =>
          sent.between(mayaSession, new Date(0), new Date(Date.now() + 1000));

        const first = yield* effects.notify(owner, notice, step("n1"));
        expect((yield* effects.notify(owner, notice, step("n1"))).id).toBe(
          first.id
        );
        expect(
          (yield* window()).map(({ title, body, reason }) => [
            title,
            body,
            reason,
          ])
        ).toEqual([["Needs you", "From Avazal", "agent"]]);

        yield* effects.notify(
          owner,
          { ...notice, template: "fyi" },
          step("n2")
        );
        expect(yield* tagOf(effects.notify(owner, notice, step("n3")))).toBe(
          "BudgetExceeded"
        );
        expect(
          yield* tagOf(
            effects.notify(
              owner,
              { ...notice, who: outsider.memberId },
              step("n4")
            )
          )
        ).toBe("EffectRejected");

        yield* effects.undo(maya, first.id);
        expect((yield* window()).map(({ title }) => title)).toEqual([
          "For you to see",
        ]);
      })
  );

  it.effect(
    "a notice stored with conversationId and messageId still reaches the recipient (BD-005)",
    () =>
      Effect.gen(function* () {
        const { owner, maya, message } = yield* team("fx-legacy");
        const db = yield* Database;
        yield* Effect.promise(() =>
          db.insert(ambientReceipt).values({
            id: "arcp_legacy",
            organizationId: owner.organizationId,
            stepKey: "legacy-notice",
            actorId: owner.userId,
            recipientId: maya.userId,
            effect: {
              _tag: "Notify",
              ...message,
              who: maya.memberId,
              template: "done",
            },
            subjectKey: "legacy",
            targetRef: {
              _tag: "Avazal",
              id: message.conversationId,
              message: message.messageId,
              thread: null,
            },
            createdAt: new Date(),
          })
        );
        const notices = yield* (yield* SentNotices).between(
          { organizationId: maya.organizationId, userId: maya.userId },
          new Date(0),
          new Date(Date.now() + 1000)
        );
        expect(
          notices.map(({ title, place }) => [title, place?.conversationId])
        ).toEqual([["Done", message.conversationId]]);
      })
  );

  it.effect(
    "tasks.create links the task to its message and undo deletes both",
    () =>
      Effect.gen(function* () {
        const { owner, message } = yield* team("fx-task");
        const effects = yield* AmbientEffects;
        const created = yield* effects.createTask(
          owner,
          {
            conversationId: message.conversationId,
            listId: LIST,
            title: "Export hangs on big CSVs",
            messageId: message.messageId,
          },
          step("t1")
        );
        expect(created.target).toMatchObject({
          _tag: "ChatList",
          fileId: LIST,
        });
        const linked = () =>
          Effect.flatMap(Database, (db) =>
            Effect.promise(() =>
              db
                .select({
                  basis: brainLink.basis,
                  undoneAt: brainLink.undoneAt,
                })
                .from(brainLink)
                .where(eq(brainLink.organizationId, owner.organizationId))
            )
          );
        expect((yield* linked()).map(({ basis }) => basis)).toEqual(["task"]);

        yield* effects.undo(owner, created.id);
        expect(deleted).toContain(
          created.effect._tag === "CreateTask" ? created.effect.itemId : ""
        );
        expect(
          (yield* linked()).every(({ undoneAt }) => undoneAt !== null)
        ).toBe(true);
      })
  );
});
