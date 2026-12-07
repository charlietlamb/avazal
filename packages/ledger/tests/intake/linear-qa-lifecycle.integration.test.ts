import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import {
  bindLinear,
  disconnectLinear,
} from "../../src/sources/linear/install/linear-connections";
import { RUN } from "../support/test-slack";
import { rows, storeLayer } from "../support/test-store";

const workspace = (id: string, name: string) => ({
  id,
  name,
  urlKey: "acme",
  teams: [{ id: `${id}-eng`, key: "ENG", name: "Engineering", issueCount: 1 }],
});

it.live(storeLayer())("linear connector lifecycle", (test) => {
  test.effect(
    "disconnecting twice stays clean and reconnecting renames the source",
    () =>
      Effect.gen(function* () {
        const db = yield* LedgerDatabase;
        const org = `org_linear_qa_${RUN}`;
        const id = `linear-qa-${RUN}`;
        const actor = { orgId: org, userId: "usr_admin" };
        yield* bindLinear(db, actor, workspace(id, "Acme")).pipe(Effect.orDie);
        expect(yield* disconnectLinear(db, org, id)).toBe(true);
        expect(yield* disconnectLinear(db, org, id)).toBe(true);
        expect(yield* disconnectLinear(db, org, `${id}-other`)).toBe(false);
        expect(
          yield* bindLinear(db, actor, workspace(id, "Acme Inc")).pipe(
            Effect.orDie
          )
        ).toBe("connected");
        expect(
          yield* rows(
            sql`select i.state, s.name from ledger.linear_installs i
              join ledger.sources s on s.org_id = i.org_id and s.id = i.source_id
              where i.organization_id = ${id}`
          )
        ).toEqual([{ state: "active", name: "Linear · Acme Inc" }]);
        expect(
          yield* bindLinear(
            db,
            { orgId: `${org}_other`, userId: "usr_admin" },
            workspace(id, "Acme")
          ).pipe(Effect.orDie)
        ).toBe("conflict");
      })
  );
});
