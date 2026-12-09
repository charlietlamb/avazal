import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { migrateLedger } from "../../src/db/ledger-migrated";
import { execute, rows, work } from "../support/test-store";
import {
  commit,
  commitUrl,
  deployed,
  deployLayer,
  deployment,
  drain,
  githubOf,
  merged,
  opened,
  pull,
  settle,
  shaOf,
} from "./deploy-support";
import { attached, derive, idOf, link, partOf, ticket } from "./work-support";

const kinds = (org: string, subject: string) =>
  Effect.map(attached(org, subject), (rows) => rows.map(({ kind }) => kind));

it.live(deployLayer)("ref-only commit bridges", (test) => {
  test.effect("a deploy of a commit in no chain attaches to nothing", () =>
    Effect.gen(function* () {
      const org = "org_deploy_stray";
      const github = yield* githubOf(org);
      yield* github("pull_request", merged(1, shaOf(1)));
      yield* github("deployment_status", deployed(7, shaOf(2), "success"));
      yield* settle(org);
      expect(yield* attached(org, deployment(7))).toEqual([]);
      expect((yield* partOf(org)).has(commit(shaOf(2)))).toBe(false);
      const view = yield* work(org, pull(1));
      expect(view.events.map((event) => String(event.subject))).not.toContain(
        deployment(7)
      );
    })
  );

  test.effect("a commit two chains share by auto links joins neither", () =>
    Effect.gen(function* () {
      const org = "org_deploy_spread";
      const github = yield* githubOf(org);
      yield* github("pull_request", opened(1));
      yield* github("pull_request", opened(2));
      yield* link(org, commit(shaOf(3)), pull(1), "child_of", "auto");
      yield* link(org, commit(shaOf(3)), pull(2), "child_of", "auto");
      yield* github("deployment_status", deployed(7, shaOf(3), "success"));
      yield* settle(org);
      const members = yield* partOf(org);
      expect(members.get(pull(1))).not.toBe(members.get(pull(2)));
      expect(members.has(commit(shaOf(3)))).toBe(false);
      expect(yield* kinds(org, commit(shaOf(3)))).toEqual(["auto", "auto"]);
      expect(yield* attached(org, deployment(7))).toEqual([]);
    })
  );

  test.effect("a commit cited by two pull requests merges nothing", () =>
    Effect.gen(function* () {
      const org = "org_deploy_cited";
      const github = yield* githubOf(org);
      const body = `Rebased on ${commitUrl(shaOf(4))}`;
      yield* github("pull_request", opened(1, body));
      yield* github("pull_request", opened(2, body));
      yield* github("deployment_status", deployed(7, shaOf(4), "success"));
      yield* settle(org);
      const members = yield* partOf(org);
      expect(members.get(pull(1))).toBe(idOf(org, pull(1)));
      expect(members.get(pull(2))).toBe(idOf(org, pull(2)));
      expect(members.has(commit(shaOf(4)))).toBe(false);
      expect(yield* attached(org, deployment(7))).toEqual([]);
    })
  );

  test.effect(
    "a release headed at another pull request's merge commit stays its own chain",
    () =>
      Effect.gen(function* () {
        const org = "org_deploy_release_head";
        const github = yield* githubOf(org);
        const headed = <B extends ReturnType<typeof opened>>(body: B) => ({
          ...body,
          pull_request: {
            ...body.pull_request,
            head: { ref: "dev", sha: shaOf(6) },
          },
        });
        yield* github("pull_request", merged(1, shaOf(6)));
        yield* github("pull_request", headed(opened(2)));
        yield* github("pull_request", headed(merged(2, shaOf(7))));
        yield* settle(org);
        const members = yield* partOf(org);
        expect(members.get(pull(1))).toBe(idOf(org, pull(1)));
        expect(members.get(pull(2))).toBe(idOf(org, pull(2)));
        expect(members.get(commit(shaOf(6)))).toBe(idOf(org, pull(1)));
        expect(members.get(commit(shaOf(7)))).toBe(idOf(org, pull(2)));
      })
  );

  test.effect(
    "a replayed merge of the head's pull request keeps the release its own chain",
    () =>
      Effect.gen(function* () {
        const org = "org_deploy_release_replay";
        const github = yield* githubOf(org);
        const first = merged(1, shaOf(6));
        const headed = <B extends ReturnType<typeof opened>>(body: B) => ({
          ...body,
          pull_request: {
            ...body.pull_request,
            head: { ref: "dev", sha: shaOf(6) },
          },
        });
        yield* github("pull_request", first);
        yield* github("pull_request", headed(opened(2)));
        yield* github("pull_request", headed(merged(2, shaOf(7))));
        yield* settle(org);
        yield* github("pull_request", {
          ...first,
          pull_request: { ...first.pull_request, body: "Fix 1 again" },
        });
        const second = headed(merged(2, shaOf(7)));
        yield* github("pull_request", {
          ...second,
          pull_request: { ...second.pull_request, body: "Fix 2 again" },
        });
        yield* execute(
          sql`update ledger.deliveries d set event_ids = (
              select array_agg(e.id) from ledger.events e
              where e.org_id = d.org_id and e.type = 'github.pull_request.merged')
            where d.org_id = ${org} and d.reason = 'conflict'`
        );
        yield* migrateLedger;
        yield* drain;
        yield* settle(org);
        const versions = yield* rows<{ n: string }>(
          sql`select count(*)::text as n from ledger.events where org_id = ${org} and subject = ${pull(1)} and type = 'github.pull_request.merged'`
        );
        expect(versions[0]?.n).toBe("2");
        const members = yield* partOf(org);
        expect(members.get(pull(2))).toBe(idOf(org, pull(2)));
        expect(members.get(commit(shaOf(6)))).toBe(idOf(org, pull(1)));
      })
  );

  test.effect(
    "the rollout re-derives a release an older pass folded into its head's chain, once",
    () =>
      Effect.gen(function* () {
        const org = "org_deploy_release_refresh";
        const github = yield* githubOf(org);
        const release = {
          ...opened(2),
          pull_request: {
            ...opened(2).pull_request,
            head: { ref: "dev", sha: shaOf(6) },
          },
        };
        yield* github("pull_request", merged(1, shaOf(6)));
        yield* github("pull_request", release);
        yield* settle(org);
        yield* execute(
          sql`update ledger.work_members set work_id = ${idOf(org, pull(1))}
            where org_id = ${org} and subject = ${pull(2)} and until_seq is null`
        );
        const watermark = () =>
          rows<{ seq: string }>(
            sql`select seq::text from ledger.watermarks where org_id = ${org}`
          );
        const [before] = yield* watermark();
        yield* migrateLedger;
        const refreshed = yield* rows<{ from_ref: string; to_ref: string }>(
          sql`select from_ref, to_ref from ledger.edges
            where org_id = ${org} and until_seq > ${before?.seq} and rel = 'child_of'`
        );
        expect(refreshed).toEqual([
          { from_ref: commit(shaOf(6)), to_ref: pull(2) },
        ]);
        yield* derive(org, Number(before?.seq));
        const members = yield* partOf(org);
        expect(members.get(pull(2))).toBe(idOf(org, pull(2)));
        expect(members.get(commit(shaOf(6)))).toBe(idOf(org, pull(1)));
        const settled = yield* watermark();
        yield* migrateLedger;
        expect(yield* watermark()).toEqual(settled);
      })
  );

  test.effect("a ticket never seen merges no chains", () =>
    Effect.gen(function* () {
      const org = "org_deploy_ghost";
      const github = yield* githubOf(org);
      yield* github("pull_request", opened(1));
      yield* github("pull_request", opened(2));
      yield* link(org, pull(1), ticket(9));
      yield* link(org, pull(2), ticket(9));
      yield* settle(org);
      const members = yield* partOf(org);
      expect(members.get(pull(2))).not.toBe(members.get(pull(1)));
    })
  );

  test.effect("two pull requests merged as one sha are one chain", () =>
    Effect.gen(function* () {
      const org = "org_deploy_same_sha";
      const github = yield* githubOf(org);
      yield* github("pull_request", merged(1, shaOf(5)));
      yield* github("pull_request", merged(2, shaOf(5)));
      yield* github("deployment_status", deployed(7, shaOf(5), "success"));
      yield* settle(org);
      const members = yield* partOf(org);
      expect(members.get(pull(2))).toBe(members.get(pull(1)));
      expect(yield* kinds(org, deployment(7))).toEqual(["touches"]);
    })
  );
});
