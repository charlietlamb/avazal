import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect, Exit } from "effect";
import { message } from "../work/work-support";
import {
  ask,
  askId,
  CHARLIE,
  counts,
  DAN,
  group,
  inbox,
  inboxLayer,
  join,
  MAYA,
  personOf,
  post,
} from "./inbox-support";

it.live(inboxLayer)("inbox reads", (test) => {
  test.effect("an open mention needs a reply where it was asked", () =>
    Effect.gen(function* () {
      const org = "org_inbox_mention";
      yield* join(org, CHARLIE);
      const event = yield* post(org, message(1));
      yield* ask(org, { id: askId(1), root: message(1), event });
      const [item] = yield* group(org, CHARLIE, "needsYou");
      expect(item).toMatchObject({
        ask: askId(1),
        shownAs: "reply",
        place: { source: "slack", name: "#support" },
        exit: "reply",
        unread: true,
        cause: { _tag: "asked", event: { id: event } },
      });
      expect(yield* counts(org, CHARLIE)).toEqual({
        needsYou: 1,
        waiting: 0,
        hidden: 0,
      });
    })
  );

  test.effect("asks a bot stored before bots were classified stay out", () =>
    Effect.gen(function* () {
      const org = "org_inbox_bot_askers";
      yield* join(org, CHARLIE);
      const askers = [
        { actor: "github:user:ghost", name: "ghost" },
        { actor: "linear:user:capy-id", name: "Capy" },
        { actor: MAYA, name: "Maya" },
      ];
      for (const [n, { actor, name }] of askers.entries()) {
        const event = yield* post(org, message(n + 1), actor, { name });
        yield* ask(org, {
          id: askId(n + 1),
          root: message(n + 1),
          event,
          asker: actor,
        });
      }
      expect(
        (yield* group(org, CHARLIE, "needsYou")).map((item) => item.ask)
      ).toEqual([askId(3)]);
      expect(yield* counts(org, CHARLIE)).toEqual({
        needsYou: 1,
        waiting: 0,
        hidden: 0,
      });
    })
  );

  test.effect(
    "a Slack ask names and pictures its asker and reads as its own words",
    () =>
      Effect.gen(function* () {
        const org = "org_inbox_words";
        yield* join(org, CHARLIE);
        const event = yield* post(org, message(1), MAYA, {
          name: "Maya Patel",
          image: "https://avatars.slack-edge.com/maya.png",
          text: "<@UCHARLIE> can Globex get the export fix this week?",
        });
        yield* ask(org, { id: askId(1), root: message(1), event });
        const [item] = yield* group(org, CHARLIE, "needsYou");
        expect(item).toMatchObject({
          title: "Can Globex get the export fix this week?",
          asker: {
            actor: MAYA,
            name: "Maya Patel",
            image: "https://avatars.slack-edge.com/maya.png",
          },
        });
      })
  );

  test.effect(
    "a linked asker is named like the people directory names them",
    () =>
      Effect.gen(function* () {
        const org = "org_inbox_linked_names";
        yield* join(org, CHARLIE);
        yield* join(org, MAYA);
        yield* post(org, message(1), MAYA, { name: "Maya Patel" });
        const event = yield* post(org, message(2), MAYA);
        yield* ask(org, { id: askId(1), root: message(2), event });
        const [item] = yield* group(org, CHARLIE, "needsYou");
        expect(item?.asker).toMatchObject({
          actor: MAYA,
          person: personOf(MAYA),
          name: "Maya Patel",
        });
        const detail = yield* inbox(org, CHARLIE, (store) =>
          store.get(askId(1))
        ).pipe(Effect.orDie);
        expect(detail.item.asker.name).toBe("Maya Patel");
      })
  );

  test.effect(
    "a linked asker with no stated name falls back to a readable account",
    () =>
      Effect.gen(function* () {
        const org = "org_inbox_linked_fallback";
        yield* join(org, CHARLIE);
        yield* join(org, MAYA);
        yield* join(org, "github:user:mayap", personOf(MAYA));
        const event = yield* post(org, message(1), MAYA);
        yield* ask(org, { id: askId(1), root: message(1), event });
        const [item] = yield* group(org, CHARLIE, "needsYou");
        expect(item?.asker.name).toBe("mayap");
      })
  );

  test.effect(
    "the newest ask comes first whatever it is shown as, paged by cursor",
    () =>
      Effect.gen(function* () {
        const org = "org_inbox_order";
        yield* join(org, CHARLIE);
        for (const n of [1, 2, 3]) {
          const event = yield* post(org, message(n));
          yield* ask(org, {
            id: askId(n),
            root: message(n),
            event,
            ...(n === 1 ? { kind: "decide", reason: "review" } : {}),
          });
        }
        const seen: string[] = [];
        let cursor: string | undefined;
        do {
          const page = yield* inbox(org, CHARLIE, (store) =>
            store.list({
              group: "needsYou",
              limit: 1,
              ...(cursor ? { cursor } : {}),
            })
          ).pipe(Effect.orDie);
          seen.push(...page.items.map((item) => item.ask));
          cursor = page.nextCursor ?? undefined;
        } while (cursor);
        expect(seen).toEqual([askId(3), askId(2), askId(1)]);
      })
  );

  test.effect("another member never sees your items", () =>
    Effect.gen(function* () {
      const org = "org_inbox_private";
      yield* join(org, CHARLIE);
      yield* join(org, DAN);
      const event = yield* post(org, message(1));
      yield* ask(org, { id: askId(1), root: message(1), event });
      expect(yield* group(org, DAN, "needsYou")).toEqual([]);
      expect(yield* counts(org, DAN)).toEqual({
        needsYou: 0,
        waiting: 0,
        hidden: 0,
      });
      const got = yield* Effect.exit(
        inbox(org, DAN, (store) => store.get(askId(1)))
      );
      expect(Exit.isFailure(got)).toBe(true);
    })
  );

  test.effect("get returns the thread and its files", () =>
    Effect.gen(function* () {
      const org = "org_inbox_get";
      yield* join(org, CHARLIE);
      const event = yield* post(org, message(1));
      yield* ask(org, { id: askId(1), root: message(1), event });
      const detail = yield* inbox(org, CHARLIE, (store) =>
        store.get(askId(1))
      ).pipe(Effect.orDie);
      expect(detail.item.ask).toBe(askId(1));
      expect(detail.thread.map((e) => String(e.id))).toEqual([event]);
      expect(detail.files).toEqual([
        { name: "export.csv", link: "https://files.test/export.csv" },
      ]);
    })
  );
});
