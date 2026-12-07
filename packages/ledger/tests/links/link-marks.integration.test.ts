import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Option } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import {
  claimJobs,
  supersedeOlderJobs,
} from "../../src/links/jobs/store/job-repository";
import {
  markedSeq,
  saveMark,
} from "../../src/links/jobs/store/mark-repository";
import { EventStoreLive } from "../../src/store/event-store-live";
import { execute, rows, withStore } from "../support/test-store";

const OLD = "1.1.0";
const NEW = "1.2.0";

const markOf = (org: string, version: string, resume = 0) =>
  Effect.flatMap(LedgerDatabase, (db) => markedSeq(db, org, version, resume));

const save = (org: string, version: string, seq: number) =>
  Effect.flatMap(LedgerDatabase, (db) => saveMark(db, org, version, seq));

it.live(withStore(EventStoreLive))(
  "link marks across linker versions",
  (test) => {
    test.effect("a newer linker takes over an older mark from the start", () =>
      Effect.gen(function* () {
        const org = "org_marks_takeover";
        yield* markOf(org, OLD);
        yield* save(org, OLD, 40);
        expect(yield* markOf(org, NEW)).toEqual(Option.some(0));
      })
    );

    test.effect(
      "an older linker stands down and leaves a newer mark alone",
      () =>
        Effect.gen(function* () {
          const org = "org_marks_stand_down";
          yield* markOf(org, NEW);
          yield* save(org, NEW, 50);
          expect(yield* markOf(org, OLD)).toEqual(Option.none());
          yield* save(org, OLD, 90);
          expect(yield* markOf(org, NEW)).toEqual(Option.some(50));
        })
    );

    test.effect(
      "a newer linker taking the mark back from an older writer resumes its own progress",
      () =>
        Effect.gen(function* () {
          const org = "org_marks_resume";
          yield* markOf(org, NEW);
          yield* save(org, NEW, 60);
          yield* execute(
            sql`update ledger.link_marks set linker_version = ${OLD}, seq = 0 where org_id = ${org}`
          );
          expect(yield* markOf(org, NEW, 60)).toEqual(Option.some(60));
        })
    );

    test.effect("versions compare by number, not by text", () =>
      Effect.gen(function* () {
        const org = "org_marks_numeric";
        yield* markOf(org, "1.10.0");
        yield* save(org, "1.10.0", 7);
        expect(yield* markOf(org, "1.9.0")).toEqual(Option.none());
        expect(yield* markOf(org, "1.10.0")).toEqual(Option.some(7));
      })
    );

    test.effect("a worker claims only its own linker version's jobs", () =>
      Effect.gen(function* () {
        const org = "org_marks_claim";
        yield* execute(sql`
        insert into ledger.link_jobs (org_id, root, linker_version, due_at, state)
        values (${org}, 'slack:C1/1.000', ${OLD}, now() - interval '1 minute', 'pending'),
               (${org}, 'slack:C1/1.000', ${NEW}, now() - interval '1 minute', 'pending')`);
        const db = yield* LedgerDatabase;
        const now = new Date();
        const claimed = yield* Effect.promise(() =>
          claimJobs(db, 100, NEW, {
            now,
            until: new Date(now.getTime() + 60_000),
            token: "own-version",
            maxAttempts: 5,
          })
        );
        expect(
          claimed
            .filter((job) => job.orgId === org)
            .map(({ linkerVersion }) => linkerVersion)
        ).toEqual([NEW]);
      })
    );

    test.effect(
      "due jobs of an older linker are superseded, newer and unversioned ones are kept",
      () =>
        Effect.gen(function* () {
          const org = "org_marks_supersede";
          yield* execute(sql`
          insert into ledger.link_jobs (org_id, root, linker_version, due_at, state)
          values (${org}, 'slack:C1/1.000', ${OLD}, now() - interval '1 minute', 'pending'),
                 (${org}, 'slack:C1/1.000', ${NEW}, now() - interval '1 minute', 'pending'),
                 (${org}, 'slack:C1/1.000', 'v1', now() - interval '1 minute', 'pending'),
                 (${org}, 'slack:C1/1.000', '1.10.0', now() - interval '1 minute', 'pending')`);
          const db = yield* LedgerDatabase;
          yield* Effect.promise(() => supersedeOlderJobs(db, NEW, new Date()));
          const found = yield* rows<{
            linker_version: string;
            reason: string | null;
            state: string;
          }>(
            sql`select linker_version, state, reason from ledger.link_jobs where org_id = ${org} order by linker_version`
          );
          expect(found).toEqual([
            { linker_version: OLD, state: "skipped", reason: "superseded" },
            { linker_version: "1.10.0", state: "pending", reason: null },
            { linker_version: NEW, state: "pending", reason: null },
            { linker_version: "v1", state: "pending", reason: null },
          ]);
        })
    );
  }
);
