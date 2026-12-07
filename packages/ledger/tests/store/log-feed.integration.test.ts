import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { search, tailAfter } from "../support/test-store";
import { link, message, pr, workLayer, write } from "../work/work-support";

const UNMAPPED = "delivery:d1";

it.live(workLayer)("log feed", (test) => {
  test.effect(
    "unmapped deliveries stay out of the feed unless asked for by type",
    () =>
      Effect.gen(function* () {
        const org = "org_log_unmapped";
        yield* write(org, message(1), "slack.message.posted");
        yield* write(org, UNMAPPED, "github.received");
        const subjects = (items: readonly { readonly subject: string }[]) =>
          items.map((event) => event.subject);
        expect(subjects((yield* search(org, {})).items)).toEqual([message(1)]);
        expect(
          subjects((yield* tailAfter(org, { afterSeq: 0 })).items)
        ).toEqual([message(1)]);
        expect(
          subjects((yield* search(org, { type: "github.received" })).items)
        ).toEqual([UNMAPPED]);
      })
  );

  test.effect(
    "an inferred link judged on a message's subject shows on its event",
    () =>
      Effect.gen(function* () {
        const org = "org_log_inferred";
        yield* write(org, pr(7), "github.pull_request.opened");
        yield* write(org, message(1), "slack.message.posted");
        yield* link(org, message(1), pr(7), "discusses", "inferred");
        const posted = (yield* search(org, {})).items.find(
          (event) => event.subject === message(1)
        );
        expect(posted?.refs).toEqual([
          expect.objectContaining({
            from: message(1),
            to: pr(7),
            rel: "discusses",
            tier: "inferred",
          }),
        ]);
      })
  );
});
