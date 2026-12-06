import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { work } from "../support/test-store";
import {
  derive,
  idOf,
  item,
  link,
  pr,
  stamp,
  ticket,
  workLayer,
} from "./work-support";

const moved = (org: string, state: string, stateType: string) =>
  stamp(org, ticket(1), { state, stateType });

it.live(workLayer)("Linear workflow states", (test) => {
  test.effect("a custom completed state closes and ships the ticket", () =>
    Effect.gen(function* () {
      const org = "org_linear_released";
      yield* moved(org, "In Progress", "started");
      yield* stamp(org, pr(1), { state: "merged" });
      yield* link(org, pr(1), ticket(1));
      yield* moved(org, "Released", "completed");
      yield* derive(org, 0);
      expect((yield* item(org, idOf(org, ticket(1))))?.state).toBe("closed");
      expect((yield* work(org, ticket(1))).board).toBe("shipped");
    })
  );

  test.effect("a custom canceled state reads canceled", () =>
    Effect.gen(function* () {
      const org = "org_linear_wont_fix";
      yield* moved(org, "Won't fix", "canceled");
      yield* derive(org, 0);
      expect((yield* item(org, idOf(org, ticket(1))))?.state).toBe("closed");
      expect((yield* work(org, ticket(1))).board).toBe("canceled");
    })
  );

  test.effect("a started state named In Review reads in progress", () =>
    Effect.gen(function* () {
      const org = "org_linear_in_review";
      yield* moved(org, "In Review", "started");
      yield* derive(org, 0);
      expect((yield* work(org, ticket(1))).board).toBe("in_progress");
    })
  );

  test.effect("a completed-looking name in an unstarted state stays todo", () =>
    Effect.gen(function* () {
      const org = "org_linear_named_done";
      yield* moved(org, "Done", "unstarted");
      yield* derive(org, 0);
      expect((yield* item(org, idOf(org, ticket(1))))?.state).toBe("open");
      expect((yield* work(org, ticket(1))).board).toBe("todo");
    })
  );
});
