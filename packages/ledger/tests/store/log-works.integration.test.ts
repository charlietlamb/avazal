import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { MAX_PAGE } from "../../src/schema/page";
import { search, tailAfter, timeline } from "../support/test-store";
import {
  derive,
  idOf,
  link,
  message,
  pr,
  stamp,
  workLayer,
  write,
} from "../work/work-support";

const seedChain = (org: string) =>
  Effect.gen(function* () {
    yield* stamp(org, pr(1), { state: "open" });
    yield* write(org, message(1), "slack.message.posted");
    yield* derive(org, 0);
  });

it.live(workLayer)("log chains", (test) => {
  test.effect(
    "search names the chain each event belongs to and hides work lifecycle",
    () =>
      Effect.gen(function* () {
        const org = "org_log_works";
        yield* seedChain(org);
        const page = yield* search(org, {});
        const subjects: string[] = page.items.map((event) => event.subject);
        expect(subjects.toSorted()).toEqual([message(1), pr(1)].toSorted());
        const opened = page.items.find((event) => event.subject === pr(1));
        expect(
          page.works?.map((work): Record<string, string> => ({ ...work }))
        ).toEqual([
          {
            subject: pr(1),
            id: idOf(org, pr(1)),
            key: "app#1",
            title: opened?.title ?? "",
            board: "in_review",
          },
        ]);
        const lifecycle = yield* search(org, { typePrefix: "avazal.work." });
        expect(lifecycle.items.length).toBeGreaterThan(0);
      })
  );

  test.effect("tail names chains and hides work lifecycle", () =>
    Effect.gen(function* () {
      const org = "org_tail_works";
      yield* seedChain(org);
      const page = yield* tailAfter(org, { afterSeq: 0 });
      expect(
        page.items.filter((event) => event.type.startsWith("avazal.work."))
      ).toEqual([]);
      expect(page.works?.map((work) => [work.subject, work.key])).toEqual([
        [pr(1), "app#1"],
      ]);
    })
  );

  test.effect(
    "a reply to a chain's root message takes the root's chain in search, tail and timeline",
    () =>
      Effect.gen(function* () {
        const org = "org_reply_works";
        const actor = "slack:user:U1";
        yield* stamp(org, pr(1), { state: "open" });
        yield* write(org, message(1), "slack.message.posted", {}, undefined, {
          actor,
        });
        yield* link(org, message(1), pr(1), "implements", "extracted");
        yield* write(org, message(2), "slack.message.posted", {}, undefined, {
          actor,
          refs: [{ to: message(1), rel: "replies_to" }],
        });
        yield* derive(org, 0);
        const chained = (works: readonly { subject: string; id: string }[]) =>
          works
            .filter((work) => work.subject.startsWith("slack:"))
            .map((work) => [work.subject, work.id])
            .toSorted();
        const expected = [
          [message(1), idOf(org, pr(1))],
          [message(2), idOf(org, pr(1))],
        ];
        expect(chained((yield* search(org, {})).works ?? [])).toEqual(expected);
        expect(
          chained((yield* tailAfter(org, { afterSeq: 0 })).works ?? [])
        ).toEqual(expected);
        const groups = (yield* timeline(org, { actor, limit: 10 })).items;
        expect(groups.map((group) => group._tag)).toEqual(["work"]);
      })
  );

  test.effect(
    "a full page whose events each sit in their own chain names every chain",
    () =>
      Effect.gen(function* () {
        const org = "org_full_page_works";
        yield* Effect.forEach(
          Array.from({ length: MAX_PAGE }, (_, n) => n + 1),
          (n) => stamp(org, pr(n), { state: "open" })
        );
        yield* derive(org, 0);
        const page = yield* search(org, { limit: MAX_PAGE });
        expect(page.items).toHaveLength(MAX_PAGE);
        expect(page.works).toHaveLength(MAX_PAGE);
      })
  );
});
