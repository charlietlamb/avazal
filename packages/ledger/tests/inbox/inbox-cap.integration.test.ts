import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { createdIds, execute, seedSource } from "../support/test-store";
import { message, write } from "../work/work-support";
import {
  ask,
  askId,
  CHARLIE,
  group,
  inboxLayerWith,
  join,
  MAYA,
  post,
} from "./inbox-support";

const minutesAgo = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000).toISOString();

it.live(inboxLayerWith({ INBOX_MAX_ASKS: "1" }))("inbox cap", (test) => {
  test.effect(
    "asks the viewer cannot see do not use up the cap ahead of visible ones",
    () =>
      Effect.gen(function* () {
        const org = "org_inbox_cap_hidden";
        yield* join(org, CHARLIE);
        const shown = yield* post(org, message(1), MAYA, {
          at: minutesAgo(10),
        });
        yield* ask(org, { id: askId(1), root: message(1), event: shown });
        yield* seedSource(org, "src_private", "slack");
        yield* execute(
          sql`update ledger.sources set private_to = 'per_someone_else' where org_id = ${org} and id = 'src_private'`
        );
        const hidden = yield* write(
          org,
          message(2),
          "slack.message.posted",
          { channelName: "secret", teamId: "T1" },
          "src_private",
          { actor: MAYA, at: minutesAgo(1) }
        );
        yield* ask(org, {
          id: askId(2),
          root: message(2),
          event: createdIds(hidden)[0] ?? "",
        });
        const items = yield* group(org, CHARLIE, "needsYou");
        expect(items.map(({ ask: id }) => id)).toEqual([askId(1)]);
      })
  );
});
