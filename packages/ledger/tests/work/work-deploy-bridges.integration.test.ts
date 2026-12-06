import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { work } from "../support/test-store";
import {
  commit,
  commitUrl,
  deployed,
  deployLayer,
  deployment,
  githubOf,
  merged,
  opened,
  pull,
  settle,
  shaOf,
} from "./deploy-support";
import { attached, idOf, link, partOf, ticket } from "./work-support";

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
