import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import {
  atNextSeq,
  createdIds,
  execute,
  seedSource,
  setSourceEnabled,
} from "../support/test-store";
import { message, write } from "../work/work-support";
import {
  ask,
  askId,
  CHARLIE,
  counts,
  group,
  inbox,
  inboxLayerWith,
  join,
  MAYA,
  post,
} from "./inbox-support";

const minutesAgo = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000).toISOString();

const hiddenCases = [
  {
    name: "a private source",
    hide: (org: string, source: string) =>
      execute(
        sql`update ledger.sources set private_to = 'per_someone_else' where org_id = ${org} and id = ${source}`
      ),
  },
  {
    name: "a disabled source",
    hide: (org: string, source: string) => setSourceEnabled(org, source, false),
  },
  {
    name: "a restricted scope",
    hide: (org: string, _source: string, event: string) =>
      execute(sql`insert into ledger.restricted_scopes (org_id, key_scope, viewers)
        select org_id, key_scope, array['per_someone_else']::text[]
        from ledger.events where org_id = ${org} and id = ${event}`),
  },
  {
    name: "an erased source",
    hide: (org: string, source: string) =>
      execute(sql`insert into ledger.erasures (org_id, scope, key, generation, source_id, erased_at)
        values (${org}, 'source', ${source}, 1, ${source}, now())`),
  },
  {
    name: "a retired event version",
    hide: (org: string, _source: string, event: string) =>
      atNextSeq(org, (seq) => [
        sql`update ledger.current_versions set until_seq = ${seq}
          where org_id = ${org} and event_id = ${event}`,
      ]),
  },
];

it.live(inboxLayerWith({ INBOX_MAX_ASKS: "1" }))("inbox cap", (test) => {
  for (const [index, { name, hide }] of hiddenCases.entries()) {
    test.effect(`an ask from ${name} is hidden before applying the cap`, () =>
      Effect.gen(function* () {
        const org = `org_inbox_cap_hidden_${index}`;
        const source = "src_hidden";
        yield* join(org, CHARLIE);
        const shown = yield* post(org, message(1), MAYA, {
          at: minutesAgo(10),
        });
        yield* ask(org, { id: askId(1), root: message(1), event: shown });
        yield* seedSource(org, source, "slack");
        const [hidden] = createdIds(
          yield* write(
            org,
            message(2),
            "slack.message.posted",
            { channelName: "secret", teamId: "T1" },
            source,
            { actor: MAYA, at: minutesAgo(1), target: "C_PRIVATE" }
          )
        );
        if (hidden === undefined) {
          return yield* Effect.dieMessage(
            "Expected to create the hidden ask event"
          );
        }
        yield* ask(org, { id: askId(2), root: message(2), event: hidden });
        expect(
          (yield* group(org, CHARLIE, "needsYou")).map(({ ask: id }) => id)
        ).toEqual([askId(2)]);
        yield* hide(org, source, hidden);

        const items = yield* group(org, CHARLIE, "needsYou");
        expect(items.map(({ ask: id }) => id)).toEqual([askId(1)]);
        expect(yield* counts(org, CHARLIE)).toEqual({
          needsYou: 1,
          waiting: 0,
          hidden: 0,
        });
        const failure = yield* Effect.flip(
          inbox(org, CHARLIE, (store) => store.get(askId(2)))
        );
        expect(failure._tag).toBe("AskNotFound");
      })
    );
  }
});
