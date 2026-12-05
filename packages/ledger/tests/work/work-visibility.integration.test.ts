import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { sql } from "drizzle-orm";
import { Effect, Fiber } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { updateSourceReplaying } from "../../src/intake/store/remap-repository";
import {
  disableInstall,
  upsertInstall,
} from "../../src/sources/slack/store/install-repository";
import {
  eraseMessage,
  eraseSource,
  eraseUninstalled,
  shredChannel,
} from "../../src/sources/slack/store/purge-repository";
import type { LedgerDb } from "../../src/store/ledger-db";
import { WorkDeriver } from "../../src/work/work-deriver";
import { execute, setSourceEnabled } from "../support/test-store";
import {
  derive,
  idOf,
  item,
  lifecycle,
  type Place,
  partOf,
  pr,
  stamp,
  workLayer,
} from "./work-support";

const HIDDEN = "src_hidden";
const CHANNEL = "C1";

type State = "open" | "closed";

const onDb = <A, E>(run: (db: LedgerDb) => Effect.Effect<A, E>) =>
  Effect.flatMap(LedgerDatabase, run).pipe(Effect.orDie);

const now = () => new Date();

const disable = (org: string) =>
  onDb((db) =>
    disableInstall(db, org, HIDDEN, new Date(Date.now() + 60_000), now())
  );

const install = (org: string) =>
  onDb((db) =>
    upsertInstall(
      db,
      org,
      HIDDEN,
      {
        apiAppId: "A1",
        botUserId: "UBOT",
        enterpriseId: undefined,
        installedBy: "test",
        isEnterpriseInstall: false,
        scopes: [],
        teamId: `T_${org}`,
        workspaceKey: `T_${org}`,
      },
      now(),
      () => Promise.resolve(new Uint8Array([1]))
    )
  );

const patchEnabled = (org: string, enabled: boolean) =>
  onDb((db) =>
    Effect.promise(() =>
      updateSourceReplaying(db, {
        at: now(),
        batchId: `bat_${org}_${enabled}`,
        orgId: org,
        sourceId: HIDDEN,
        patch: { enabled },
      })
    )
  );

const mergedOutOfSight = (org: string, place: Place = {}) =>
  Effect.gen(function* () {
    yield* stamp(org, pr(1), { state: "open" });
    yield* stamp(org, pr(1), { state: "merged" }, HIDDEN, place);
  });

const stateOf = (org: string) =>
  Effect.map(item(org, idOf(org, pr(1))), (found) => found?.state);

const settlesTo = (org: string, state: State) =>
  Effect.flatMap(
    eventually(stateOf(org), (found) => found === state),
    (found) => Effect.sync(() => expect(found).toBe(state))
  );

const followed = <E, R>(
  org: string,
  before: State,
  change: Effect.Effect<unknown, E, R>,
  after: State
) =>
  Effect.gen(function* () {
    const running = yield* Effect.fork((yield* WorkDeriver).run);
    yield* settlesTo(org, before);
    yield* change;
    yield* settlesTo(org, after);
    yield* Fiber.interrupt(running);
  });

it.live(workLayer)("work visibility", (test) => {
  test.effect("disabling an install re-derives on the tail alone", () =>
    Effect.gen(function* () {
      const org = "org_vis_disable";
      yield* mergedOutOfSight(org);
      yield* followed(org, "closed", disable(org), "open");
    })
  );

  test.effect("reinstalling re-derives on the tail alone", () =>
    Effect.gen(function* () {
      const org = "org_vis_reinstall";
      yield* mergedOutOfSight(org);
      yield* disable(org);
      yield* followed(org, "open", install(org), "closed");
    })
  );

  test.effect(
    "the sources API enabled patch re-derives on the tail alone",
    () =>
      Effect.gen(function* () {
        const org = "org_vis_patch";
        yield* mergedOutOfSight(org);
        yield* followed(org, "closed", patchEnabled(org, false), "open");
        yield* followed(org, "open", patchEnabled(org, true), "closed");
      })
  );

  test.effect("erasing a source re-derives on the tail alone", () =>
    Effect.gen(function* () {
      const org = "org_vis_erase_source";
      yield* mergedOutOfSight(org);
      yield* followed(
        org,
        "closed",
        onDb((db) => eraseSource(db, org, HIDDEN, now())),
        "open"
      );
    })
  );

  test.effect(
    "erasing an uninstalled source re-derives on the tail alone",
    () =>
      Effect.gen(function* () {
        const org = "org_vis_erase_uninstalled";
        yield* mergedOutOfSight(org);
        yield* install(org);
        const disabledAt = now();
        yield* execute(
          sql`update ledger.slack_installs set disabled_at = ${disabledAt} where org_id = ${org}`
        );
        yield* followed(
          org,
          "closed",
          onDb((db) => eraseUninstalled(db, org, HIDDEN, disabledAt, now())),
          "open"
        );
      })
  );

  test.effect("erasing a message re-derives on the tail alone", () =>
    Effect.gen(function* () {
      const org = "org_vis_erase_message";
      yield* mergedOutOfSight(org, { key: "m1" });
      yield* followed(
        org,
        "closed",
        onDb((db) => eraseMessage(db, org, HIDDEN, CHANNEL, "m1", now())),
        "open"
      );
    })
  );

  test.effect("shredding a channel re-derives on the tail alone", () =>
    Effect.gen(function* () {
      const org = "org_vis_shred";
      yield* mergedOutOfSight(org, { target: CHANNEL });
      yield* execute(
        sql`insert into ledger.source_targets (org_id, source_id, target, state, chosen_by, chosen_at) values (${org}, ${HIDDEN}, ${CHANNEL}, 'recording', 'test', now())`
      );
      yield* followed(
        org,
        "closed",
        onDb((db) => shredChannel(db, org, HIDDEN, CHANNEL, now())),
        "open"
      );
    })
  );

  test.effect("a deriver stopped during a disable catches up on restart", () =>
    Effect.gen(function* () {
      const org = "org_vis_catch_up";
      yield* mergedOutOfSight(org);
      const deriver = yield* WorkDeriver;
      const running = yield* Effect.fork(deriver.run);
      yield* settlesTo(org, "closed");
      yield* Fiber.interrupt(running);
      yield* disable(org);
      expect(yield* stateOf(org)).toBe("closed");
      yield* deriver.catchUp;
      expect(yield* stateOf(org)).toBe("open");
    })
  );

  test.effect(
    "a disable and re-enable between two passes changes nothing",
    () =>
      Effect.gen(function* () {
        const org = "org_vis_flap";
        yield* mergedOutOfSight(org);
        const cursor = yield* derive(org, 0);
        const id = idOf(org, pr(1));
        const history = yield* lifecycle(org, id);
        yield* patchEnabled(org, false);
        yield* patchEnabled(org, true);
        yield* derive(org, cursor);
        expect(yield* stateOf(org)).toBe("closed");
        expect(yield* lifecycle(org, id)).toEqual(history);
      })
  );

  test.effect("a disable seen by one pass and a re-enable by the next", () =>
    Effect.gen(function* () {
      const org = "org_vis_flap_seen";
      yield* mergedOutOfSight(org);
      let cursor = yield* derive(org, 0);
      yield* patchEnabled(org, false);
      cursor = yield* derive(org, cursor);
      expect(yield* stateOf(org)).toBe("open");
      yield* patchEnabled(org, true);
      yield* derive(org, cursor);
      expect(yield* stateOf(org)).toBe("closed");
    })
  );

  test.effect(
    "a disable reopens the item while only another PR is written",
    () =>
      Effect.gen(function* () {
        const org = "org_vis_probe_a";
        yield* mergedOutOfSight(org);
        let cursor = yield* derive(org, 0);
        expect(yield* stateOf(org)).toBe("closed");
        yield* disable(org);
        yield* stamp(org, pr(2), { state: "open" });
        cursor = yield* derive(org, cursor);
        yield* derive(org, cursor);
        yield* (yield* WorkDeriver).catchUp;
        expect(yield* stateOf(org)).toBe("open");
        expect(yield* lifecycle(org, idOf(org, pr(1)))).toEqual([
          "opened",
          "closed",
          "settled",
          "reopened",
        ]);
      })
  );

  test.effect("erasing a PR's only source ends its membership", () =>
    Effect.gen(function* () {
      const org = "org_vis_probe_b";
      yield* stamp(org, pr(1), { state: "open" }, HIDDEN);
      const cursor = yield* derive(org, 0);
      expect((yield* partOf(org)).get(pr(1))).toBe(idOf(org, pr(1)));
      yield* onDb((db) => eraseSource(db, org, HIDDEN, now()));
      yield* derive(org, cursor);
      expect((yield* partOf(org)).has(pr(1))).toBe(false);
    })
  );

  test.effect("a subject seen only through a hidden source gets no item", () =>
    Effect.gen(function* () {
      const org = "org_work_hidden_only";
      yield* stamp(org, pr(7), { state: "open" }, HIDDEN);
      yield* setSourceEnabled(org, HIDDEN, false);
      yield* derive(org, 0);
      expect(yield* item(org, idOf(org, pr(7)))).toBeUndefined();
    })
  );
});
