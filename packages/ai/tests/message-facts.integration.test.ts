import { expect } from "bun:test";
import {
  insertContactEmails,
  insertContacts,
} from "@avazal/contacts/sealed-seed";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { sealedTablesAsync } from "@avazal/crypto/sealed-tables-async";
import { Database } from "@avazal/db/client";
import { MailStoreLive } from "@avazal/mail/mail-store";
import { it } from "@avazal/testing/effect-test";
import { TestDatabase } from "@avazal/testing/test-database";
import { Effect, Layer } from "effect";
import { knownContactThreads } from "../src/repositories/message-facts";
import { seedAccount } from "./mail-seed";

const Harness = MailStoreLive.pipe(
  Layer.provideMerge(CryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const EPOCH = new Date(0);

it.live(Harness, 60_000)("knownContactThreads", (it) => {
  it.effect(
    "reads the thread count of the viewer's own contact, ignoring hidden ones and other users",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const sealed = yield* sealedTablesAsync;
        const { accountId, organizationId, userId } =
          yield* seedAccount("known-sender");
        const other = yield* seedAccount("other-user");
        const seed = (
          id: string,
          owner: string,
          address: string,
          hidden = false
        ) =>
          Effect.zipRight(
            insertContacts([
              {
                id,
                organizationId:
                  owner === userId ? organizationId : other.organizationId,
                userId: owner,
                threadCount: 3,
                hidden,
                createdAt: EPOCH,
                updatedAt: EPOCH,
              },
            ]),
            insertContactEmails([
              {
                organizationId:
                  owner === userId ? organizationId : other.organizationId,
                userId: owner,
                address,
                contactId: id,
              },
            ])
          );
        yield* seed("cnt_maya", userId, "maya@fund.example");
        yield* seed("cnt_gone", userId, "gone@fund.example", true);
        yield* seed("cnt_theirs", other.userId, "ben@fund.example");
        const count = (email: string) =>
          Effect.promise(() =>
            knownContactThreads(
              db,
              sealed,
              { accountId, organizationId },
              email
            )
          );

        expect({
          maya: yield* count("MAYA@fund.example"),
          hidden: yield* count("gone@fund.example"),
          otherUser: yield* count("ben@fund.example"),
          empty: yield* count(""),
        }).toEqual({ maya: 3, hidden: 0, otherUser: 0, empty: 0 });
      })
  );
});
