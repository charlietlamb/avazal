import { viewerOf } from "@avazal/chat/repositories/db/viewer";
import { ChatLater } from "@avazal/chat/repositories/messages/chat-later";
import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { Database } from "@avazal/db/client";
import { member as memberTable } from "@avazal/db/schema";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import {
  type AgentNoticeTemplate,
  type AmbientEffect,
  type BudgetExceeded,
  type ChatMessageRef,
  EffectNotUndoable,
  EffectRejected,
  type ReceiptId,
} from "@avazal/schema/ambient/effects";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { Member, MemberId, Session } from "@avazal/schema/principal";
import type { LinkAddInput } from "@avazal/schema/public/links";
import type { TaskCreateInput } from "@avazal/schema/public/tasks";
import { type ObjectRef, refKey } from "@avazal/schema/refs/object-ref";
import {
  changeSummary,
  type FieldChange,
} from "@avazal/schema/tasks/change-summary";
import {
  EMPTY_VALUE,
  fieldWithRole,
  type TaskValueUpdate,
} from "@avazal/schema/tasks/tasks";
import {
  progressValue,
  TODO_PROGRESS_FIELD,
} from "@avazal/schema/tasks/todo-progress";
import { and, eq } from "drizzle-orm";
import { Array as Arr, Clock, Context, Effect, Layer, Option } from "effect";
import { messageObject } from "../domain/links/message-object";
import {
  type Origin,
  ReceiptStore,
  type StoredReceipt,
} from "../repositories/receipt-store";
import { BrainLinks } from "./brain-links";
import { AmbientNotices } from "./notices/notices";

type Applied = Effect.Effect<StoredReceipt, EffectRejected>;

export interface ReminderSetInput extends ChatMessageRef {
  readonly at: Date;
  readonly who?: MemberId;
}

export interface NoticeSendInput extends ChatMessageRef {
  readonly template: AgentNoticeTemplate;
  readonly triggerId?: TriggerId;
  readonly who: MemberId;
}

export interface TaskRowInput extends TaskCreateInput {
  readonly source?: ChatMessageRef;
}

interface TaskAt {
  readonly conversationId: ConversationId;
  readonly itemId: ExternalId;
  readonly listId: ExternalId;
}

export interface TaskUpdateInput extends TaskAt {
  readonly updates: Arr.NonEmptyReadonlyArray<TaskValueUpdate>;
}

export interface AmbientEffectsShape {
  readonly createTask: (
    member: Member,
    input: TaskRowInput,
    origin: Origin
  ) => Applied;
  readonly link: (
    member: Member,
    input: LinkAddInput,
    origin: Origin
  ) => Applied;
  readonly notify: (
    member: Member,
    input: NoticeSendInput,
    origin: Origin
  ) => Effect.Effect<StoredReceipt, EffectRejected | BudgetExceeded>;
  readonly remind: (
    member: Member,
    input: ReminderSetInput,
    origin: Origin
  ) => Applied;
  readonly revert: (
    receipt: StoredReceipt,
    by: Member
  ) => Effect.Effect<void, EffectNotUndoable>;
  readonly undo: (
    member: Member,
    id: ReceiptId
  ) => Effect.Effect<void, EffectNotUndoable>;
  readonly updateTask: (
    member: Member,
    input: TaskUpdateInput,
    origin: Origin
  ) => Applied;
}

export class AmbientEffects extends Context.Tag(
  "@avazal/ambient/AmbientEffects"
)<AmbientEffects, AmbientEffectsShape>() {}

const rejected = (message: string) => new EffectRejected({ message });
const notUndoable = (message: string) => new EffectNotUndoable({ message });

const chatMessage = (ref: ChatMessageRef): MessageRef => ({
  source: "chat",
  conversationId: ref.conversationId,
  id: ref.messageId,
});

const sessionOf = (organizationId: string, userId: string): Session => ({
  organizationId,
  userId,
});

export const AmbientEffectsLive = Layer.effect(
  AmbientEffects,
  Effect.gen(function* () {
    const db = yield* Database;
    const receipts = yield* ReceiptStore;
    const links = yield* BrainLinks;
    const surfaces = yield* ChatSurfaces;
    const later = yield* ChatLater;
    const notices = yield* AmbientNotices;
    const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));

    const once = <E>(
      member: Member,
      origin: Origin,
      apply: Effect.Effect<
        {
          readonly effect: AmbientEffect;
          readonly recipientId?: string;
          readonly subject: ObjectRef;
          readonly target: ObjectRef;
        },
        E
      >
    ) =>
      Effect.flatMap(
        receipts.atStep(member.organizationId, origin.stepKey),
        Option.match({
          onSome: Effect.succeed,
          onNone: () =>
            Effect.flatMap(Effect.zip(apply, now), ([applied, at]) =>
              receipts.insert(
                {
                  ...applied,
                  subject: refKey(applied.subject),
                  organizationId: member.organizationId,
                  actorId: member.userId,
                  origin,
                },
                at
              )
            ),
        })
      );

    const userOf = (organizationId: string, memberId: MemberId) =>
      Effect.promise(() =>
        db
          .select({ userId: memberTable.userId })
          .from(memberTable)
          .where(
            and(
              eq(memberTable.organizationId, organizationId),
              eq(memberTable.id, memberId)
            )
          )
      ).pipe(
        Effect.flatMap(([row]) =>
          row === undefined
            ? Effect.fail(rejected("No member with that id in this workspace."))
            : Effect.succeed(row.userId)
        )
      );

    const inConversation = (session: Session, conversationId: ConversationId) =>
      Effect.flatMap(
        Effect.promise(() => viewerOf(db, session, conversationId)),
        (viewer) =>
          viewer === undefined
            ? Effect.fail(rejected("That person isn't in the conversation."))
            : Effect.void
      );

    const aboutOf = (
      member: Member,
      { conversationId, messageId, source }: TaskRowInput
    ): Effect.Effect<ChatMessageRef | undefined, EffectRejected> => {
      if (source === undefined) {
        return Effect.succeed(
          messageId === undefined ? undefined : { conversationId, messageId }
        );
      }
      return messageId === undefined
        ? Effect.as(
            inConversation(
              sessionOf(member.organizationId, member.userId),
              source.conversationId
            ),
            source
          )
        : Effect.fail(rejected("Link the task to a message or a source."));
    };

    const createTask = (member: Member, input: TaskRowInput, origin: Origin) =>
      once(
        member,
        origin,
        Effect.gen(function* () {
          const { conversationId, listId } = input;
          const about = yield* aboutOf(member, input);
          const list = yield* surfaces.tasks(member, conversationId, listId);
          const title = fieldWithRole(list.fields, "title");
          if (title === undefined) {
            return yield* rejected("That list has no title field.");
          }
          const task = yield* surfaces.createTask(
            member,
            conversationId,
            listId,
            {
              values: {
                [title.id]: {
                  _tag: "Text",
                  rich: {
                    blocks: [
                      {
                        _tag: "Section",
                        inlines: [{ _tag: "Text", text: input.title }],
                      },
                    ],
                  },
                },
              },
            }
          );
          const target: ObjectRef = {
            _tag: "ChatList",
            fileId: listId,
            item: task.id,
          };
          const message =
            about === undefined ? null : messageObject(chatMessage(about));
          const link =
            message === null
              ? undefined
              : yield* links.add({
                  organizationId: member.organizationId,
                  from: message,
                  to: target,
                  kind: "about",
                  basis: "task",
                  by: member.userId,
                });
          return {
            effect: {
              _tag: "CreateTask" as const,
              conversationId,
              listId,
              itemId: task.id,
              ...(link === undefined ? {} : { linkId: link.id }),
            },
            subject: message ?? target,
            target,
          };
        }).pipe(
          Effect.catchTags({
            WriteNotFound: () => Effect.fail(rejected("No such list here.")),
            Rejected: (error) => Effect.fail(rejected(error.reason)),
          })
        )
      ).pipe(Effect.withSpan("AmbientEffects.createTask"));

    const writeField = (
      member: Session,
      at: TaskAt,
      update: TaskValueUpdate,
      progressRevision?: FieldChange["progressRevision"]
    ) =>
      surfaces.updateTask(
        member,
        at.conversationId,
        at.listId,
        at.itemId,
        update,
        progressRevision
      );

    const restoreFields = (
      member: Session,
      at: TaskAt,
      changes: readonly FieldChange[]
    ) =>
      Effect.forEach(
        changes,
        ({ fieldId, previous, progressRevision }) =>
          writeField(
            member,
            at,
            { fieldId, value: previous },
            progressRevision === undefined
              ? undefined
              : { ...progressRevision, version: progressRevision.version + 1 }
          ),
        { discard: true }
      );

    const updateTask = (
      member: Member,
      { updates, ...at }: TaskUpdateInput,
      origin: Origin
    ) =>
      once(
        member,
        origin,
        Effect.gen(function* () {
          if (
            updates.length > 1 &&
            updates.some(({ fieldId }) => fieldId === TODO_PROGRESS_FIELD)
          ) {
            return yield* rejected(
              "Set Avazal progress separately from other Todo fields"
            );
          }
          const { conversationId, listId, itemId } = at;
          const list = yield* surfaces.tasks(member, conversationId, listId);
          const task = list.tasks.find(({ id }) => id === itemId);
          if (task === undefined) {
            return yield* rejected("No such task in that list.");
          }
          const changes = Arr.map(updates, ({ fieldId, value }) => ({
            fieldId,
            previous:
              fieldId === TODO_PROGRESS_FIELD
                ? progressValue(task.progress)
                : (task.values[fieldId] ?? EMPTY_VALUE),
            value,
            ...(fieldId === TODO_PROGRESS_FIELD && task.updatedAt !== null
              ? {
                  progressRevision: {
                    sourceAt: task.updatedAt.toISOString(),
                    version: task.progressVersion ?? 0,
                  },
                }
              : {}),
          }));
          yield* Effect.forEach(
            changes,
            ({ fieldId, value, progressRevision }, index) =>
              writeField(member, at, { fieldId, value }, progressRevision).pipe(
                Effect.tapError(() =>
                  Effect.ignore(
                    restoreFields(member, at, changes.slice(0, index))
                  )
                )
              ),
            { discard: true }
          );
          const target: ObjectRef = {
            _tag: "ChatList",
            fileId: listId,
            item: itemId,
          };
          return {
            effect: {
              _tag: "UpdateTask" as const,
              conversationId,
              listId,
              itemId,
              changes,
              summary: changeSummary(list.fields, task, changes),
            },
            subject: target,
            target,
          };
        }).pipe(
          Effect.catchTags({
            WriteNotFound: () => Effect.fail(rejected("No such task here.")),
            Rejected: (error) => Effect.fail(rejected(error.reason)),
          })
        )
      ).pipe(Effect.withSpan("AmbientEffects.updateTask"));

    const remind = (member: Member, input: ReminderSetInput, origin: Origin) =>
      once(
        member,
        origin,
        Effect.gen(function* () {
          const who = input.who ?? member.memberId;
          const session = sessionOf(
            member.organizationId,
            yield* userOf(member.organizationId, who)
          );
          const key = {
            conversationId: input.conversationId,
            messageId: input.messageId,
          };
          const previous = yield* later.reminder(session, key);
          const saved = yield* later.save(session, {
            ...key,
            remindAt: input.at,
          });
          if (Option.isNone(saved)) {
            return yield* rejected("That person isn't in the conversation.");
          }
          const target = messageObject(chatMessage(input));
          return {
            effect: {
              _tag: "Remind" as const,
              ...key,
              who,
              at: input.at,
              previous: Option.match(previous, {
                onNone: () => null,
                onSome: ({ remindAt }) => remindAt,
              }),
              existed: Option.isSome(previous),
            },
            recipientId: session.userId,
            subject: target,
            target,
          };
        })
      ).pipe(Effect.withSpan("AmbientEffects.remind"));

    const notify = (member: Member, input: NoticeSendInput, origin: Origin) =>
      notices
        .send(
          member,
          origin,
          Effect.gen(function* () {
            const recipientId = yield* userOf(member.organizationId, input.who);
            yield* inConversation(
              sessionOf(member.organizationId, recipientId),
              input.conversationId
            );
            const target = messageObject(chatMessage(input));
            return {
              effect: {
                _tag: "Notify" as const,
                subject: target,
                who: input.who,
                template: input.template,
                ...(input.triggerId === undefined
                  ? {}
                  : { triggerId: input.triggerId }),
              },
              recipientId,
              target,
            };
          })
        )
        .pipe(
          Effect.catchTag("JobQueueError", Effect.die),
          Effect.withSpan("AmbientEffects.notify")
        );

    const link = (member: Member, input: LinkAddInput, origin: Origin) =>
      once(
        member,
        origin,
        Effect.gen(function* () {
          if (refKey(input.from) === refKey(input.to)) {
            return yield* rejected("A thing can't be linked to itself.");
          }
          const added = yield* links.add({
            organizationId: member.organizationId,
            from: input.from,
            to: input.to,
            kind: input.kind,
            basis: "agent",
            by: member.userId,
          });
          if (added.undoneAt !== undefined) {
            return yield* rejected(
              "Someone removed that link, so Avazal won't add it again."
            );
          }
          return {
            effect: { _tag: "AddLink" as const, linkId: added.id },
            subject: input.from,
            target: input.to,
          };
        })
      ).pipe(Effect.withSpan("AmbientEffects.link"));

    const unlinkQuietly = (
      by: Member,
      linkId: Parameters<typeof links.unlink>[1]
    ) => Effect.ignore(links.unlink(by, linkId));

    const inverse = (
      receipt: StoredReceipt,
      by: Member
    ): Effect.Effect<void, unknown> => {
      const { effect } = receipt;
      const actor = sessionOf(receipt.organizationId, receipt.actorId);
      switch (effect._tag) {
        case "CreateTask":
          return Effect.zipRight(
            surfaces.deleteTask(
              actor,
              effect.conversationId,
              effect.listId,
              effect.itemId
            ),
            effect.linkId === undefined
              ? Effect.void
              : unlinkQuietly(by, effect.linkId)
          );
        case "Remind":
          return Effect.flatMap(
            userOf(receipt.organizationId, effect.who),
            (userId) => {
              const session = sessionOf(receipt.organizationId, userId);
              const key = {
                conversationId: effect.conversationId,
                messageId: effect.messageId,
              };
              return effect.existed
                ? Effect.asVoid(
                    later.save(session, { ...key, remindAt: effect.previous })
                  )
                : Effect.asVoid(later.remove(session, key));
            }
          );
        case "Notify":
          return Effect.void;
        case "AddLink":
          return unlinkQuietly(by, effect.linkId);
        case "UpdateTask":
          return restoreFields(actor, effect, effect.changes);
        default:
          return effect satisfies never;
      }
    };

    const revert = (receipt: StoredReceipt, by: Member) =>
      Effect.gen(function* () {
        if (receipt.undoneAt !== undefined) {
          return yield* notUndoable("That was already undone.");
        }
        yield* inverse(receipt, by).pipe(
          Effect.mapError(() =>
            notUndoable("Avazal couldn't undo that. Try again.")
          )
        );
        yield* receipts.undo(
          receipt.organizationId,
          receipt.id,
          by.userId,
          yield* now
        );
      }).pipe(
        Effect.withSpan("AmbientEffects.revert"),
        Effect.annotateLogs({ receiptId: receipt.id })
      );

    const undo = Effect.fn("AmbientEffects.undo")(function* (
      member: Member,
      id: ReceiptId
    ) {
      const found = yield* receipts.find(member.organizationId, id);
      if (
        Option.isNone(found) ||
        (found.value.actorId !== member.userId &&
          found.value.recipientId !== member.userId)
      ) {
        return yield* notUndoable("Nothing of yours to undo with that id.");
      }
      yield* revert(found.value, member);
    });

    return AmbientEffects.of({
      createTask,
      link,
      notify,
      remind,
      revert,
      undo,
      updateTask,
    });
  })
);
