import { afterAll, beforeAll, expect } from "bun:test";
import { writeFileSync } from "node:fs";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { fake } from "../../support/test-slack";
import { linkJudgeLayer } from "../harness/scenario-layer";
import { syntheticOrg } from "../harness/synthetic-org";
import { cast } from "../org/cast";
import { type Quality, qualityOf, scored } from "./link-quality";
import { linkingStories } from "./linking-stories";
import { judged, labelWith, oracleJudge } from "./oracle-judge";

const member = (user: string | null) =>
  Object.values(cast).find((who) => who.slack === user);

beforeAll(() => {
  fake.handlers.set("users.info", (call) => {
    const found = member(call.params.get("user"));
    return found === undefined
      ? { body: { ok: false, error: "user_not_found" } }
      : {
          body: {
            ok: true,
            user: {
              id: found.slack,
              name: found.name.toLowerCase(),
              profile: { real_name: found.name },
            },
          },
        };
  });
});

const results: Quality[] = [];
const inputs: Record<string, unknown[]> = {};

afterAll(() => {
  fake.handlers.delete("users.info");
  const report = { ...scored(results), inputs };
  if (process.env.LINK_REPORT) {
    writeFileSync(process.env.LINK_REPORT, JSON.stringify(report, null, 2));
  }
});

it.live(linkJudgeLayer(oracleJudge))("linking quality", (test) => {
  for (const [index, story] of linkingStories.entries()) {
    test.effect(story.name, () =>
      Effect.gen(function* () {
        labelWith(story.groups);
        const org = yield* syntheticOrg(`lq${index}`);
        const subjects = yield* story.play(org);
        yield* org.transport.settle;
        const quality = yield* qualityOf(org, story, subjects);
        results.push(quality);
        inputs[story.name] = [...judged];
        expect({
          merged: [...quality.found].filter((pair) => !quality.gold.has(pair)),
          missed: [...quality.gold].filter((pair) => !quality.found.has(pair)),
          stale: quality.absent,
          dropped: quality.dropped,
        }).toEqual({ merged: [], missed: [], stale: [], dropped: [] });
      })
    );
  }
});
