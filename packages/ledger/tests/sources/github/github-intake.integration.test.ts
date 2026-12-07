import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { Door } from "../../../src/intake/door";
import { MapJob } from "../../../src/intake/map-job";
import { githubSource, signedGithub } from "../../support/test-github";
import { intakeLayer } from "../../support/test-intake";
import { rows } from "../../support/test-store";
import merged from "./fixtures/pull_request.merged.json";
import push from "./fixtures/push.json";

const EVENT_ID = /^evt_/;
const RUN = Date.now().toString(36);
const GUID = (suffix: number) =>
  `5f0c9f0e-6a64-4a7f-9d2b-0b8f2f7a1c${String(suffix).padStart(2, "0")}`;

const receive = (source: string, event: string, body: unknown, guid: string) =>
  Effect.flatMap(Door, (door) =>
    door.receive(source, signedGithub(event, body, guid))
  );

const drain = Effect.flatMap(MapJob, (job) => job.runOnce);

const events = (org: string) =>
  rows<{ logical_id: string; type: string }>(
    sql`select logical_id, type from ledger.events where org_id = ${org} order by seq`
  );

const deliveries = (org: string) =>
  rows<{ state: string; reason: string | null }>(
    sql`select state, reason from ledger.deliveries where org_id = ${org} order by received_at`
  );

const edges = (org: string) =>
  rows<{ from_ref: string; to_ref: string; rel: string; tier: string }>(
    sql`select from_ref, to_ref, rel, tier from ledger.edges where org_id = ${org} and until_seq is null order by seq`
  );

it.live(intakeLayer)("github intake", (test) => {
  test.effect(
    "a signed pull request merge lands the pull request with verified edges to its head and merge commits",
    () =>
      Effect.gen(function* () {
        const org = `org_github_merge_${RUN}`;
        const source = yield* githubSource(org);
        const accepted = yield* receive(
          source,
          "pull_request",
          merged,
          GUID(1)
        );
        expect(accepted._tag).toBe("accepted");
        yield* drain;
        expect(yield* events(org)).toEqual([
          {
            logical_id: `${source}:pr:acme/shop:12:merged:bbb2222`,
            type: "github.pull_request.merged",
          },
        ]);
        expect(yield* edges(org)).toEqual([
          {
            from_ref: "github:acme/shop/commit/aaa1111",
            to_ref: expect.stringMatching(EVENT_ID),
            rel: "child_of",
            tier: "verified",
          },
          {
            from_ref: "github:acme/shop/commit/bbb2222",
            to_ref: expect.stringMatching(EVENT_ID),
            rel: "child_of",
            tier: "verified",
          },
        ]);
      })
  );

  test.effect("a redelivered GUID adds nothing", () =>
    Effect.gen(function* () {
      const org = `org_github_redeliver_${RUN}`;
      const source = yield* githubSource(org);
      const first = yield* receive(source, "pull_request", merged, GUID(2));
      const again = yield* receive(source, "pull_request", merged, GUID(2));
      yield* drain;
      expect(first._tag).toBe("accepted");
      expect(again._tag).toBe("duplicate");
      expect((yield* events(org)).length).toBe(1);
      expect((yield* deliveries(org)).length).toBe(1);
    })
  );

  test.effect(
    "a GitHub merge read by a backfill and by a live webhook is one logical id",
    () =>
      Effect.gen(function* () {
        const org = `org_github_one_id_${RUN}`;
        const source = yield* githubSource(org);
        yield* receive(source, "pull_request", merged, GUID(3));
        yield* drain;
        yield* receive(source, "pull_request", merged, GUID(4));
        yield* drain;
        const later = {
          ...merged,
          pull_request: {
            ...merged.pull_request,
            title: "Renamed after merge",
          },
        };
        yield* receive(source, "pull_request", later, GUID(5));
        yield* drain;
        yield* receive(source, "push", push, GUID(6));
        yield* drain;
        const stored = yield* events(org);
        expect(stored.filter((event) => event.type.endsWith("merged"))).toEqual(
          [
            {
              logical_id: `${source}:pr:acme/shop:12:merged:bbb2222`,
              type: "github.pull_request.merged",
            },
          ]
        );
        expect((yield* deliveries(org)).map(({ reason }) => reason)).toEqual([
          null,
          null,
          "conflict",
          null,
        ]);
        expect(stored.map(({ logical_id }) => logical_id)).toEqual([
          `${source}:pr:acme/shop:12:merged:bbb2222`,
          `${source}:commit:acme/shop:main:bbb2222`,
          `${source}:commit:acme/shop:main:ccc3333`,
        ]);
      })
  );
});
