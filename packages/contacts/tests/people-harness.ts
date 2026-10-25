import { makeConnectionsMemory } from "@avazal/auth/connections";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { Database } from "@avazal/db/client";
import { account } from "@avazal/db/schema";
import { GmailFake, GmailFakeLive } from "@avazal/gmail-fake";
import { MailAccountId } from "@avazal/mail/account";
import { MailAccounts, MailAccountsLive } from "@avazal/mail/mail-accounts";
import { MailTokensLive } from "@avazal/mail/mail-tokens";
import { scopesFor } from "@avazal/schema/deliverability";
import { seedOrganization } from "@avazal/testing/fixtures";
import { TestDatabase } from "@avazal/testing/test-database";
import { FetchHttpClient } from "@effect/platform";
import { Effect, Layer } from "effect";
import { ContactJobs } from "../src/services/contact-jobs";
import {
  ContactProjection,
  ContactProjectionLive,
} from "../src/services/contact-projection";
import { GooglePeopleLive, PeopleConfig } from "../src/services/google-people";
import { PeopleSyncLive } from "../src/services/people-sync";
import { type Mail, type Mailbox, seedMail } from "./seed";

const connections = makeConnectionsMemory();

export const PeopleHarness = PeopleSyncLive.pipe(
  Layer.provideMerge(Layer.mergeAll(GooglePeopleLive, ContactProjectionLive)),
  Layer.provideMerge(
    Layer.mergeAll(
      MailTokensLive,
      Layer.succeed(
        ContactJobs,
        ContactJobs.of({
          enqueue: () => Effect.void,
        })
      ),
      Layer.effect(
        PeopleConfig,
        Effect.map(GmailFake, (fake) => ({ apiUrl: fake.baseUrl }))
      )
    )
  ),
  Layer.provideMerge(
    Layer.mergeAll(connections.layer, MailAccountsLive, FetchHttpClient.layer)
  ),
  Layer.provideMerge(CryptoMemoryKmsLive),
  Layer.provideMerge(Layer.mergeAll(TestDatabase, GmailFakeLive))
);

export const runPeople = <A>(
  effect: Effect.Effect<A, unknown, Layer.Layer.Success<typeof PeopleHarness>>
) =>
  Effect.runPromise(Effect.provide(effect, PeopleHarness).pipe(Effect.scoped));

export const connectPeople = (
  slug: string,
  granted: boolean,
  mails: (box: Mailbox) => readonly Mail[]
) =>
  Effect.gen(function* () {
    const fake = yield* GmailFake;
    const db = yield* Database;
    const mailboxes = yield* MailAccounts;
    const owner = yield* seedOrganization(slug);
    const sub = `sub-${slug}`;
    yield* Effect.promise(() =>
      db.insert(account).values({
        id: `acct_${slug}`,
        accountId: sub,
        providerId: "gmail",
        userId: owner.userId,
        createdAt: new Date(0),
        updatedAt: new Date(0),
      })
    );
    const accountId = yield* mailboxes
      .create({
        id: MailAccountId.make(`macc_${slug}`),
        ...owner,
        authAccountId: `acct_${slug}`,
        provider: "gmail",
        email: fake.emailAddress,
        now: new Date(0),
      })
      .pipe(Effect.flatMap(Effect.fromNullable), Effect.orDie);
    for (const signal of ["BackfillStarted", "BackfillCompleted"] as const) {
      yield* mailboxes.applySignal(accountId, { _tag: signal }, new Date(0));
    }
    if (granted) {
      yield* mailboxes.recordGrant(
        accountId,
        scopesFor(["contacts"]).join(" ")
      );
    }
    const response = yield* Effect.promise(() =>
      fetch(fake.tokenUrl, {
        method: "POST",
        body: new URLSearchParams({ grant_type: "authorization_code" }),
      }).then((res) => res.json() as Promise<{ access_token: string }>)
    );
    connections.control.grant(sub, response.access_token);
    const box: Mailbox = { accountId, email: fake.emailAddress, ...owner };
    yield* seedMail(box, mails(box));
    const projection = yield* ContactProjection;
    yield* projection.backfill(accountId);
    return box;
  });
