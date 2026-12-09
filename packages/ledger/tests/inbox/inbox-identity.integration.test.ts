import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { assignActor } from "../support/graph";
import { atNextSeq } from "../support/test-store";
import { derive, message, pr, stamp } from "../work/work-support";
import {
  ask,
  askId,
  CHARLIE,
  DAN,
  group,
  inbox,
  inboxLayer,
  join,
  MAYA,
  personOf,
  post,
} from "./inbox-support";

const CHARLIE_ALIAS = "github:user:charlie";
const MAYA_ALIAS = "github:user:maya";

it.live(inboxLayer)("inbox identity", (test) => {
  test.effect(
    "a cursor keeps the applied people for an ask and its event at the original watermark",
    () =>
      Effect.gen(function* () {
        const org = "org_inbox_identity_cursor";
        yield* join(org, CHARLIE_ALIAS, personOf(CHARLIE));
        yield* join(org, MAYA_ALIAS, personOf(MAYA));
        yield* join(org, DAN);
        yield* atNextSeq(org, (seq) => [
          sql`insert into ledger.identities (org_id, actor, person_id, tier, confidence, applied, seq)
            values (${org}, ${MAYA_ALIAS}, ${personOf(DAN)}, 'inferred', 0.5, false, ${seq})`,
        ]);
        const event = yield* post(org, message(1), MAYA_ALIAS);
        yield* ask(org, {
          id: askId(1),
          event,
          root: message(1),
          asker: MAYA_ALIAS,
          addressee: CHARLIE_ALIAS,
        });
        const newer = yield* post(org, message(2));
        yield* ask(org, {
          id: askId(2),
          event: newer,
          root: message(2),
          addressee: CHARLIE_ALIAS,
          kind: "decide",
        });
        const page = (cursor?: string) =>
          inbox(org, CHARLIE, (store) =>
            store.list({ group: "needsYou", limit: 1, cursor })
          ).pipe(Effect.orDie);
        const first = yield* page();
        expect(first.items.map((item) => item.ask)).toEqual([askId(2)]);
        if (first.nextCursor === null) {
          return yield* Effect.dieMessage("Expected the second Inbox page");
        }

        yield* assignActor(org, MAYA_ALIAS, personOf(DAN));
        yield* assignActor(org, CHARLIE_ALIAS, personOf(DAN));
        expect(yield* group(org, CHARLIE, "needsYou")).toEqual([]);
        const [current] = (yield* group(org, DAN, "needsYou")).filter(
          (item) => item.ask === askId(1)
        );
        expect(current?.asker.person).toBe(personOf(DAN));

        const { items } = yield* page(first.nextCursor);
        expect(items).toHaveLength(1);
        expect(items[0]).toMatchObject({
          ask: askId(1),
          asker: { actor: MAYA_ALIAS, person: personOf(MAYA) },
          cause: {
            _tag: "asked",
            event: { id: event, person: personOf(MAYA) },
          },
        });
      })
  );

  test.effect(
    "a reply from a linked address moves only its owner's ask into Waiting",
    () =>
      Effect.gen(function* () {
        const org = "org_inbox_identity_waiting";
        yield* join(org, CHARLIE);
        yield* join(org, CHARLIE_ALIAS, personOf(CHARLIE));
        yield* join(org, DAN);
        yield* stamp(org, pr(1), { state: "open" });
        yield* derive(org, 0);
        const event = yield* post(org, pr(1));
        yield* ask(org, {
          id: askId(1),
          root: pr(1),
          event,
          addressee: CHARLIE_ALIAS,
        });
        const reply = yield* post(org, pr(1), CHARLIE);
        expect(yield* group(org, CHARLIE, "needsYou")).toEqual([]);
        expect(yield* group(org, CHARLIE, "waiting")).toMatchObject([
          {
            ask: askId(1),
            stage: "waiting",
            cause: {
              _tag: "resolved",
              by: "answered",
              event: { id: reply, actor: CHARLIE, person: personOf(CHARLIE) },
            },
          },
        ]);
        expect(yield* group(org, DAN, "waiting")).toEqual([]);
      })
  );
});
