import { expect } from "bun:test";
import { SentNotices } from "@avazal/chat/ports/sent-notices";
import { ChatLater } from "@avazal/chat/repositories/messages/chat-later";
import { Database } from "@avazal/db/client";
import { ambientReceipt, brainLink } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Option } from "effect";
import { AmbientEffects } from "../src/services/ambient-effects";
import {
  deleted,
  EffectsTestLive,
  LIST,
  OPEN_TASK,
  STATUS_FIELD,
  step,
  tagOf,
  taskWrites,
  team,
  x,
} from "./support/effects-harness";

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

  it.effect(
    "TU-07 updateTask applies once per step, keeps previous values, and undo restores them",
    () =>
      Effect.gen(function* () {
        const { owner, message } = yield* team("fx-update");
        const effects = yield* AmbientEffects;
        taskWrites.values.clear();
        taskWrites.writes.length = 0;
        const input = {
          conversationId: message.conversationId,
          listId: LIST,
          itemId: OPEN_TASK,
          updates: [
            {
              fieldId: STATUS_FIELD,
              value: { _tag: "Choices", ids: ["doing"] },
            },
          ] as const,
        };
        const first = yield* effects.updateTask(owner, input, step("u1"));
        const again = yield* effects.updateTask(owner, input, step("u1"));
        expect(again.id).toBe(first.id);
        expect(taskWrites.writes).toHaveLength(1);
        expect(first.effect).toMatchObject({
          _tag: "UpdateTask",
          itemId: OPEN_TASK,
          changes: [
            {
              fieldId: STATUS_FIELD,
              previous: { _tag: "Empty" },
              value: { _tag: "Choices", ids: ["doing"] },
            },
          ],
          summary: "Fix export: empty → Doing",
        });

        yield* effects.undo(owner, first.id);
        expect(taskWrites.values.get(STATUS_FIELD)).toEqual({ _tag: "Empty" });
        expect(yield* tagOf(effects.undo(owner, first.id))).toBe(
          "EffectNotUndoable"
        );
        expect(
          yield* tagOf(
            effects.updateTask(
              owner,
              { ...input, itemId: x("Rec0MISSING") },
              step("u2")
            )
          )
        ).toBe("EffectRejected");
      })
  );

  it.effect(
    "TU-08 a write that fails partway restores the fields already written and leaves no receipt",
    () =>
      Effect.gen(function* () {
        const { owner, message } = yield* team("fx-partial");
        const effects = yield* AmbientEffects;
        taskWrites.values.clear();
        taskWrites.writes.length = 0;
        taskWrites.failOn = "Col0DONE";
        const failed = yield* tagOf(
          effects.updateTask(
            owner,
            {
              conversationId: message.conversationId,
              listId: LIST,
              itemId: OPEN_TASK,
              updates: [
                {
                  fieldId: STATUS_FIELD,
                  value: { _tag: "Choices", ids: ["doing"] },
                },
                {
                  fieldId: "Col0DONE",
                  value: { _tag: "Checkbox", checked: true },
                },
              ],
            },
            step("p1")
          )
        );
        expect(failed).toBe("EffectRejected");
        expect(taskWrites.values.get(STATUS_FIELD)).toEqual({ _tag: "Empty" });
        const receipts = yield* Effect.flatMap(Database, (db) =>
          Effect.promise(() =>
            db
              .select({ id: ambientReceipt.id })
              .from(ambientReceipt)
              .where(eq(ambientReceipt.organizationId, owner.organizationId))
          )
        );
        expect(receipts).toEqual([]);
      })
  );

  it.effect(
    "createTask links a given source instead of the list's own conversation, and only for a member of it",
    () =>
      Effect.gen(function* () {
        const { owner, outsider, message } = yield* team("fx-source");
        const effects = yield* AmbientEffects;
        const source = { ...message, messageId: x("2.000100") };
        const input = {
          conversationId: message.conversationId,
          listId: LIST,
          title: "Checkout fails on retry",
        };

        expect(
          yield* tagOf(
            effects.createTask(
              owner,
              { ...input, messageId: message.messageId, source },
              step("both")
            )
          )
        ).toBe("EffectRejected");
        expect(
          yield* tagOf(
            effects.createTask(outsider, { ...input, source }, step("outsider"))
          )
        ).toBe("EffectRejected");

        yield* effects.createTask(owner, { ...input, source }, step("source"));
        const links = yield* Effect.flatMap(Database, (db) =>
          Effect.promise(() =>
            db
              .select({ from: brainLink.fromKey })
              .from(brainLink)
              .where(eq(brainLink.organizationId, owner.organizationId))
          )
        );
        expect(links).toHaveLength(1);
        expect(links[0]?.from).toContain(source.messageId);
        expect(links[0]?.from).not.toContain(message.messageId);
      })
  );
});
