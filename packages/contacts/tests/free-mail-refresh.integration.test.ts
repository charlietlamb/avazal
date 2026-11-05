import { expect } from "bun:test";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { it } from "@avazal/testing/effect-test";
import { TestDatabase } from "@avazal/testing/test-database";
import { Effect, Layer, TestClock, TestContext } from "effect";
import {
  ContactProjection,
  ContactProjectionLive,
} from "../src/services/contact-projection";
import { refreshFreeMailContacts } from "../src/services/free-mail-refresh";
import { updateContact } from "./sealed-seed";
import { contactsOf, NOW, seedMail, seedMailbox } from "./seed";

const Harness = ContactProjectionLive.pipe(
  Layer.provideMerge(TestContext.TestContext),
  Layer.provideMerge(CryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const OLIVE = "Olive <olive@gmx.de>";

const companies = (userId: string) =>
  Effect.map(contactsOf(userId), (rows) =>
    rows.map(({ name, company, internal }) => ({ name, company, internal }))
  );

it.live(Harness, 60_000)("refreshFreeMailContacts", (it) => {
  it.effect("clears colleague and company values left on free-mail peers", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW.getTime());
      const box = yield* seedMailbox("freemail", "olive@gmx.de");
      yield* seedMail(box, [
        {
          id: "f1",
          thread: "fa",
          from: OLIVE,
          to: "Gus <gus@gmx.de>",
          hoursAgo: 9,
        },
        {
          id: "f2",
          thread: "fb",
          from: OLIVE,
          to: "Wes <wes@work.example>",
          hoursAgo: 8,
        },
      ]);
      yield* (yield* ContactProjection).backfill(box.accountId);
      const [gus] = yield* contactsOf(box.userId);
      yield* updateContact(gus?.id ?? "", box.organizationId, {
        company: "Gmx",
        internal: true,
      });

      const refreshed = yield* refreshFreeMailContacts;
      const again = yield* refreshFreeMailContacts;

      expect({
        refreshed,
        again,
        contacts: yield* companies(box.userId),
      }).toEqual({
        refreshed: 1,
        again: 0,
        contacts: [
          { name: "Gus", company: null, internal: false },
          { name: "Wes", company: "Work", internal: false },
        ],
      });
    })
  );
});
