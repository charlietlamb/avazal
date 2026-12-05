import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer } from "effect";
import { Door } from "../../../src/intake/door";
import { MapJob } from "../../../src/intake/map-job";
import { githubSource, signedGithub } from "../../support/test-github";
import { intakeLayer } from "../../support/test-intake";
import { work } from "../../support/test-store";
import { derive, workLayer } from "../../work/work-support";
import merged from "./fixtures/app.pull_request.merged.json";
import opened from "./fixtures/app.pull_request.opened.json";
import push from "./fixtures/app.push.json";

const RUN = Date.now().toString(36);
const PULL = "github:charlietlamb/avazal/pull/1371";
const AVATAR = "https://avatars.githubusercontent.com/in/3873669?v=4";
const MERGE_SHA = "1480b5a32b7b637ca1687ba45778c4f76ab9717e";

const deliveries = [
  ["pull_request", opened],
  ["pull_request", merged],
  ["push", push],
] as const;

it.live(Layer.mergeAll(intakeLayer, workLayer))("github app chain", (test) => {
  test.effect(
    "a GitHub App pull request and its merge push reach the chain with number, base and avatar",
    () =>
      Effect.gen(function* () {
        const org = `org_github_chain_${RUN}`;
        const source = yield* githubSource(org);
        const door = yield* Door;
        yield* Effect.forEach(deliveries, ([event, body], index) =>
          door.receive(
            source,
            signedGithub(
              event,
              body,
              `7a1c9f0e-6a64-4a7f-9d2b-0b8f2f7a1c${String(index).padStart(2, "0")}`
            )
          )
        );
        yield* Effect.flatMap(MapJob, (job) => job.runOnce);
        yield* derive(org, 0);

        const detailed = yield* work(org, PULL, "detailed");
        const byType = new Map(
          detailed.events.map((event) => [String(event.type), event] as const)
        );
        expect(byType.get("github.pull_request.opened")?.data).toMatchObject({
          number: 1371,
          base: "main",
          actorImage: AVATAR,
        });
        expect(byType.get("github.pull_request.merged")?.data).toMatchObject({
          number: 1371,
          base: "main",
          mergeCommitSha: MERGE_SHA,
          actorImage: AVATAR,
        });
        expect(byType.get("github.commit.pushed")?.data).toMatchObject({
          sha: MERGE_SHA,
          branch: "main",
          actorImage: AVATAR,
        });
        expect(String(byType.get("github.commit.pushed")?.actor)).toBe(
          "github:bot:usehoplite[bot]"
        );

        const concise = yield* work(org, PULL);
        expect(concise.events.every((event) => event.data === undefined)).toBe(
          true
        );
      })
  );
});
