import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { migrateLedger } from "../../src/db/ledger-migrated";
import { rows } from "../support/test-store";
import {
  deployLayer,
  githubOf,
  merged,
  opened,
  shaOf,
} from "../work/deploy-support";

const replays = (org: string) =>
  rows<{ replay_of: string }>(
    sql`select replay_of from ledger.deliveries where org_id = ${org} and replay_of is not null`
  );

it.live(deployLayer)("merged pull replay", (test) => {
  test.effect(
    "the rollout replays each merged pull request once so its contents are read",
    () =>
      Effect.gen(function* () {
        const org = "org_merged_replay";
        const github = yield* githubOf(org);
        yield* github("pull_request", opened(1));
        yield* github("pull_request", merged(1, shaOf(1)));
        yield* migrateLedger;
        const [mergedDelivery] = yield* rows<{ id: string }>(
          sql`select d.id from ledger.deliveries d join ledger.events e on e.org_id = d.org_id and e.id = any(d.event_ids)
            where d.org_id = ${org} and e.type = 'github.pull_request.merged' and d.replay_of is null`
        );
        expect((yield* replays(org)).map(({ replay_of }) => replay_of)).toEqual(
          [String(mergedDelivery?.id)]
        );
        yield* migrateLedger;
        expect(yield* replays(org)).toHaveLength(1);
      })
  );
});
