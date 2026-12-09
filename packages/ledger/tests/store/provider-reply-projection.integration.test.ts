import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { WORK_REQUEST } from "../../src/links/extract/work-request";
import { SLACK_CHANNEL_REPLY } from "../../src/store/visible";
import { assertLinks } from "../support/test-links";
import {
  createdIds,
  execute,
  search,
  tailAfter,
  timeline,
  work,
} from "../support/test-store";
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

const ASK_SOURCE = "src_projection_ask";
const PROVIDER_SOURCE = "src_projection_provider";
const ACTOR = "slack:user:U1";

const seed = (org: string, method: string) =>
  Effect.gen(function* () {
    yield* stamp(org, pr(1), { state: "open" }, PROVIDER_SOURCE);
    const [ask = ""] = createdIds(
      yield* write(org, message(1), "slack.message.posted", {}, ASK_SOURCE)
    );
    const [reply = ""] = createdIds(
      yield* write(org, message(2), "slack.message.posted", {}, undefined, {
        actor: ACTOR,
      })
    );
    yield* assertLinks(org, [
      { from: ask, to: pr(1), rel: "mentions", method },
      {
        from: reply,
        to: ask,
        rel: "replies_to",
        method: SLACK_CHANNEL_REPLY,
        tier: "auto",
      },
    ]);
    if (method !== WORK_REQUEST) {
      yield* link(org, message(1), pr(1), "follow_up_of");
    }
    yield* derive(org, 0);
    return reply;
  });

const projected = (org: string, expected: string | undefined) =>
  Effect.gen(function* () {
    const replyWork = (
      works: readonly { subject: string; id: string }[] = []
    ) => works.find(({ subject }) => subject === message(2))?.id;
    expect(replyWork((yield* search(org, {})).works)).toBe(expected);
    expect(replyWork((yield* tailAfter(org, { afterSeq: 0 })).works)).toBe(
      expected
    );
    const [group] = (yield* timeline(org, { actor: ACTOR, limit: 10 })).items;
    expect(group?._tag).toBe(expected === undefined ? "subject" : "work");
    if (expected !== undefined && group?._tag === "work") {
      expect(String(group.work.id)).toBe(expected);
    }
  });

it.live(workLayer)("provider reply projection", (test) => {
  test.effect(
    "work detail, event lookup, and timeline agree on the cited chain",
    () =>
      Effect.gen(function* () {
        const org = "org_projection_provider";
        const reply = yield* seed(org, WORK_REQUEST);
        expect(
          (yield* work(org, pr(1))).events.map(({ id }) => String(id))
        ).toContain(reply);
        yield* projected(org, idOf(org, pr(1)));
        yield* stamp(org, pr(2), { state: "open" });
        yield* link(org, message(2), pr(2), "implements");
        yield* derive(org, 0);
        yield* projected(org, idOf(org, pr(2)));
      })
  );

  test.effect("ordinary touch membership does not project a judged reply", () =>
    Effect.gen(function* () {
      const org = "org_projection_ordinary_touch";
      const reply = yield* seed(org, "reference");
      expect(
        (yield* work(org, pr(1))).events.map(({ id }) => String(id))
      ).toContain(reply);
      yield* projected(org, undefined);
    })
  );

  for (const source of [ASK_SOURCE, PROVIDER_SOURCE]) {
    test.effect(
      `no projection when ${source} is private to another viewer`,
      () =>
        Effect.gen(function* () {
          const org = `org_hidden_${source}`;
          yield* seed(org, WORK_REQUEST);
          yield* projected(org, idOf(org, pr(1)));
          yield* execute(
            sql`update ledger.sources set private_to = 'per_other' where org_id = ${org} and id = ${source}`
          );
          yield* projected(org, undefined);
        })
    );
  }
});
