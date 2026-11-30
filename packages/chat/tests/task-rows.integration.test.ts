import { expect } from "bun:test";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatEvent } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Effect, Option } from "effect";
import { type TaskRow, taskChanges } from "../src/domain/tasks/task-changes";
import {
  loadTaskRows,
  patchTaskRows,
  replaceTaskRows,
} from "../src/repositories/tasks/task-rows";
import { ChatTestLive, conversation, setUpWorkspace, x } from "./chat-fixtures";

const LIST = "F0RACE";
const WRITERS = 6;

const open: TaskRow = {
  itemId: "Rec0RACE",
  title: "Fix sync retry",
  assigneeIds: [],
  creatorId: null,
  status: null,
  done: false,
  commentCount: 0,
  updatedAt: new Date(1000),
};

const ticked: TaskRow = { ...open, done: true, updatedAt: new Date(2000) };

it.layer(ChatTestLive)("stored task rows", (it) => {
  it.effect(
    "writers ticking the same row at once announce the tick once and agree on the row",
    () =>
      Effect.gen(function* () {
        const setup = yield* setUpWorkspace("taskrace");
        const db = yield* Database;
        const sealed = yield* SealedTables;
        const scope = {
          organizationId: setup.owner.organizationId,
          workspaceId: setup.workspaceId,
        };
        yield* setup.apply([
          conversation(x("C0RACE"), {
            tabs: [{ kind: "list", label: "Launch", fileId: x(LIST) }],
          }),
        ]);
        yield* replaceTaskRows(
          db,
          sealed,
          scope,
          LIST,
          () =>
            Option.some({ change: { before: [], after: [open] }, events: [] }),
          new Date()
        );

        yield* Effect.all(
          Array.from({ length: WRITERS }, () =>
            patchTaskRows(
              db,
              sealed,
              scope,
              LIST,
              (before) =>
                Option.some({
                  change: { before, after: [ticked] },
                  events: taskChanges(LIST, before, [ticked], null),
                }),
              new Date()
            )
          ),
          { concurrency: "unbounded" }
        );
        const announced = yield* Effect.promise(() =>
          db
            .select({ payload: chatEvent.payload })
            .from(chatEvent)
            .where(
              and(
                eq(chatEvent.workspaceId, setup.workspaceId),
                eq(chatEvent.type, "task.changed")
              )
            )
        );

        expect(announced.map(({ payload }) => payload)).toMatchObject([
          { change: "completed", itemId: open.itemId },
        ]);
        expect(yield* loadTaskRows(db, sealed, scope, LIST)).toEqual([ticked]);
      })
  );
});
