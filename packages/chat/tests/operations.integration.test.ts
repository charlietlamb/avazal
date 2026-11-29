import { expect } from "bun:test";
import { randomUUID } from "node:crypto";
import { Database } from "@avazal/db/client";
import { chatOperation } from "@avazal/db/schema";
import { OPERATION_RETENTION_MS } from "@avazal/schema/chat/operations/operation-result";
import { it } from "@avazal/testing/effect-test";
import { eq, sql } from "drizzle-orm";
import {
  Cause,
  Clock,
  Effect,
  Layer,
  Logger,
  Option,
  Schema,
  TestClock,
} from "effect";
import { Rejected } from "../src/domain/errors";
import {
  ChatOperations,
  ChatOperationsLive,
} from "../src/repositories/chat-operations";
import { viewerIn } from "../src/repositories/db/viewer";
import { ChatTestLive, setUpWorkspace } from "./chat-fixtures";

const live = ChatOperationsLive.pipe(Layer.provideMerge(ChatTestLive));
const Result = Schema.Struct({ id: Schema.String, at: Schema.Date });
const STARTED_AT = Date.parse("2026-01-01T00:00:00Z");
it.effect(
  "operation journal persists encrypted results, excludes duplicate dispatch and isolates accounts",
  () =>
    Effect.andThen(
      TestClock.setTime(STARTED_AT),
      Effect.gen(function* () {
        const db = yield* Database;
        const journal = yield* ChatOperations;
        const first = yield* setUpWorkspace("operation-first");
        const second = yield* setUpWorkspace("operation-second");
        const viewer = yield* Effect.promise(() =>
          viewerIn(db, first.owner, first.workspaceId)
        );
        const other = yield* Effect.promise(() =>
          viewerIn(db, second.owner, second.workspaceId)
        );
        if (!(viewer && other)) {
          return yield* Effect.dieMessage("Missing operation viewer");
        }
        let dispatched = 0;
        const now = yield* Clock.currentTimeMillis;
        const idAt = (at: number) =>
          `${String(at).padStart(13, "0")}_${randomUUID()}`;
        const newId = () => idAt(now);
        const id = newId();
        const command = { name: "private-operation-canary" };
        const expected = { id: "S1", at: new Date("2030-01-01") };
        const write = Effect.sync(() => {
          dispatched++;
          return expected;
        });
        expect(
          yield* journal.execute(viewer, id, "create", command, Result, write)
        ).toEqual(expected);
        expect(
          yield* journal.execute(viewer, id, "create", command, Result, write)
        ).toEqual(expected);
        expect(dispatched).toBe(1);
        const mismatch = yield* journal
          .execute(viewer, id, "create", { name: "changed" }, Result, write)
          .pipe(Effect.either);
        expect(mismatch._tag).toBe("Left");
        expect(dispatched).toBe(1);
        expect(yield* journal.receipt(other, id)).toEqual(Option.none());
        expect(
          yield* journal.execute(other, id, "create", command, Result, write)
        ).toEqual(expected);
        expect(dispatched).toBe(2);
        const unknownId = newId();
        const lost = Effect.zipRight(
          Effect.sync(() => {
            dispatched++;
          }),
          Effect.fail(
            new Rejected({ reason: "Response lost", outcome: "unknown" })
          )
        );
        const firstLost = yield* journal
          .execute(viewer, unknownId, "create", command, Result, lost)
          .pipe(Effect.either);
        expect(
          firstLost._tag === "Left" && firstLost.left.reconciliationId
        ).toBe(unknownId);
        yield* journal
          .execute(viewer, unknownId, "create", command, Result, write)
          .pipe(Effect.either);
        expect(dispatched).toBe(3);
        const receipt = Option.getOrThrow(
          yield* journal.receipt(viewer, unknownId)
        );
        expect(receipt.outcome).toEqual({
          _tag: "Unresolved",
          reason: "Response lost",
          delivered: false,
        });
        const concurrentId = newId();
        yield* Effect.all(
          [
            journal
              .execute(viewer, concurrentId, "create", command, Result, write)
              .pipe(Effect.either),
            journal
              .execute(viewer, concurrentId, "create", command, Result, write)
              .pipe(Effect.either),
          ],
          { concurrency: 2 }
        );
        expect(dispatched).toBe(4);
        const futureId = idAt(now + 300_001);
        const future = yield* journal
          .execute(viewer, futureId, "create", command, Result, write)
          .pipe(Effect.either);
        expect(future._tag).toBe("Left");
        expect(dispatched).toBe(4);
        yield* Effect.promise(() =>
          db
            .update(chatOperation)
            .set({ createdAt: new Date(now - OPERATION_RETENTION_MS - 1) })
            .where(eq(chatOperation.operationId, unknownId))
        );
        yield* journal.execute(
          viewer,
          newId(),
          "create",
          command,
          Result,
          write
        );
        expect(yield* journal.receipt(viewer, unknownId)).toEqual(
          Option.none()
        );
        const rows = yield* Effect.promise(() =>
          db.select().from(chatOperation)
        );
        expect(rows).toHaveLength(4);
        expect(
          rows.every(
            (row) =>
              !Buffer.from(row.record).includes(Buffer.from(command.name))
          )
        ).toBe(true);
        const expired = yield* journal
          .execute(
            viewer,
            idAt(now - OPERATION_RETENTION_MS - 1),
            "create",
            command,
            Result,
            write
          )
          .pipe(Effect.either);
        expect(expired._tag).toBe("Left");
        expect(dispatched).toBe(5);
      }).pipe(Effect.provide(live))
    )
);

it.effect(
  "a receipt that cannot be saved after the provider accepted is logged and reported as delivered",
  () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const journal = yield* ChatOperations;
      const workspace = yield* setUpWorkspace("operation-receipt");
      const viewer = yield* Effect.promise(() =>
        viewerIn(db, workspace.owner, workspace.workspaceId)
      );
      if (!viewer) {
        return yield* Effect.dieMessage("Missing operation viewer");
      }
      const logged: { message: unknown; cause: Cause.Cause<unknown> }[] = [];
      const capture = Logger.replace(
        Logger.defaultLogger,
        Logger.make(({ message, cause }) => {
          logged.push({ message, cause });
        })
      );
      const now = yield* Clock.currentTimeMillis;
      const id = `${String(now).padStart(13, "0")}_${randomUUID()}`;
      const acceptedThenJournalBreaks = Effect.promise(() =>
        db.execute(
          sql`ALTER TABLE ${chatOperation} ADD CONSTRAINT receipts_blocked CHECK (false) NOT VALID`
        )
      ).pipe(Effect.as({ id: "S1", at: new Date("2030-01-01") }));

      const result = yield* journal
        .execute(
          viewer,
          id,
          "create",
          { name: "receipt" },
          Result,
          acceptedThenJournalBreaks
        )
        .pipe(Effect.either, Effect.provide(capture));

      expect(result._tag === "Left" && result.left.outcome).toBe("delivered");
      expect(result._tag === "Left" && result.left.reconciliationId).toBe(id);
      const entry = logged.find((log) =>
        String(log.message).includes("chat operation receipt not saved")
      );
      expect(entry && Cause.isDie(entry.cause)).toBe(true);
    }).pipe(Effect.provide(live))
);
