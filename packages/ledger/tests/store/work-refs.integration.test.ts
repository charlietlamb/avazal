import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { MAX_REFS } from "../../src/schema/envelope";
import { createdIds, work } from "../support/test-store";
import {
  derive,
  idOf,
  link,
  pr,
  ticket,
  workLayer,
  write,
} from "../work/work-support";

it.live(workLayer)("work refs", (test) => {
  test.effect(
    "an event with more links than one writer may send still opens, capped",
    () =>
      Effect.gen(function* () {
        const org = "org_work_many_refs";
        const refs = Array.from({ length: MAX_REFS }, (_, n) => ({
          to: ticket(n + 1),
          rel: "mentions",
        }));
        const [opened] = createdIds(
          yield* write(
            org,
            pr(1),
            "github.pull_request.opened",
            { state: "open" },
            undefined,
            { refs }
          )
        );
        yield* link(org, String(opened), ticket(999), "implements", "auto");
        yield* derive(org, 0);
        const view = yield* work(org, idOf(org, pr(1)), "detailed");
        expect(view.events[0]?.refs).toHaveLength(MAX_REFS);
      })
  );
});
