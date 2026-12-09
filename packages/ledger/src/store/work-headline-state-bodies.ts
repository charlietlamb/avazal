import { Effect, Option } from "effect";
import { statedOf } from "../work/lifecycle-state";
import { type EventBody, openBodies } from "./event-body";
import type { LedgerReader } from "./ledger-db";
import { linearStateRows } from "./work-headline-repository";
import type { WorkScope } from "./work-repository";

export const stateBodies = (
  db: LedgerReader,
  scope: WorkScope,
  subjects: readonly string[]
) =>
  Effect.gen(function* () {
    const states = new Map<string, EventBody>();
    if (subjects.length === 0) {
      return states;
    }
    const rows = yield* linearStateRows(db, scope, subjects);
    const opened = yield* openBodies(
      rows.map((row) => ({ ...row, org_id: scope.orgId }))
    );
    for (const [index, { subject }] of rows.entries()) {
      const body = Option.getOrUndefined(opened[index] ?? Option.none());
      if (!states.has(subject) && body && statedOf(body.data) !== undefined) {
        states.set(subject, body);
      }
    }
    return states;
  });
