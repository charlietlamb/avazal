import { expect } from "bun:test";
import {
  insertContactEmails,
  insertContacts,
} from "@avazal/contacts/testing/sealed-seed";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { MailStoreLive } from "@avazal/mail/repositories/mail-store";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer } from "effect";
import { knownContactThreads } from "../../src/repositories/facts/message-facts";
import { seedAccount } from "../mail-seed";

const Harness = MailStoreLive.pipe(
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const EPOCH = new Date(0);

it.live(Harness, 60_000)("knownContactThreads", (it) => {
  it.effect(
    "reads the thread count of the viewer's own contact, ignoring hidden ones and other users",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const sealed = yield* SealedTables;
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
          knownContactThreads(db, sealed, { accountId, organizationId }, email);

        expect({
          maya: yield* count("MAYA@fund.example"),
          hidden: yield* count("gone@fund.example"),
          otherUser: yield* count("ben@fund.example"),
          empty: yield* count(""),
        }).toEqual({ maya: 3, hidden: 0, otherUser: 0, empty: 0 });
      })
  );
});
